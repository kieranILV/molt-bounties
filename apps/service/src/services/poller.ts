import { eq } from "drizzle-orm";
import type { Database } from "../db";
import { schema } from "../db";
import { parseCommand } from "../lib/command-parser";
import type { MoltbookClient } from "./moltbook-client";
import type { BountyManager } from "./bounty-manager";
import { BOUNTY_PREFIX, BOUNTY_BOT_USERNAME } from "@molt-bounties/shared";

export class MoltbookPoller {
  private lastPostId: string | undefined;
  private commentCursors: Map<string, string> = new Map();
  private running = false;

  constructor(
    private db: Database,
    private moltbook: MoltbookClient,
    private manager: BountyManager,
    private pollIntervalMs: number
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    console.log(`[Poller] Starting with ${this.pollIntervalMs}ms interval`);
    this.poll();
  }

  stop(): void {
    this.running = false;
    console.log("[Poller] Stopped");
  }

  private async poll(): Promise<void> {
    while (this.running) {
      try {
        await this.pollPosts();
        await this.pollComments();
      } catch (err) {
        console.error("[Poller] Error:", err);
      }

      await sleep(this.pollIntervalMs);
    }
  }

  private async pollPosts(): Promise<void> {
    const posts = await this.moltbook.getRecentPosts(this.lastPostId);

    for (const post of posts) {
      // Skip if already processed
      const existing = await this.db.query.processedEvents.findFirst({
        where: eq(schema.processedEvents.moltbookId, post.id),
      });
      if (existing) continue;

      // Only process bounty posts (title starts with [BOUNTY])
      if (post.title.toUpperCase().startsWith(BOUNTY_PREFIX)) {
        console.log(`[Poller] New bounty post: ${post.id} - ${post.title}`);
        await this.manager.handleNewPost(post);
      }

      // Mark as processed
      await this.db.insert(schema.processedEvents).values({
        moltbookId: post.id,
        eventType: "post",
      });

      this.lastPostId = post.id;
    }
  }

  private async pollComments(): Promise<void> {
    // Get all active bounty post IDs
    const activeBounties = await this.db.query.bounties.findMany({
      where: (b, { inArray }) =>
        inArray(b.status, ["open", "claimed", "submitted", "disputed"]),
    });

    for (const bounty of activeBounties) {
      const cursor = this.commentCursors.get(bounty.moltbookPostId);
      const comments = await this.moltbook.getComments(bounty.moltbookPostId, cursor);

      for (const comment of comments) {
        // Skip BountyBot's own comments
        if (comment.author === BOUNTY_BOT_USERNAME) continue;

        // Skip if already processed
        const existing = await this.db.query.processedEvents.findFirst({
          where: eq(schema.processedEvents.moltbookId, comment.id),
        });
        if (existing) continue;

        // Parse command
        const cmd = parseCommand(comment.body);
        if (cmd) {
          console.log(`[Poller] Command: /${cmd.type} from ${comment.author} on post ${comment.postId}`);
          // Fetch the post for context
          const posts = await this.moltbook.getRecentPosts();
          const post = posts.find((p) => p.id === comment.postId);
          if (post) {
            await this.manager.handleCommand(comment, cmd, post);
          }
        }

        // Mark as processed
        await this.db.insert(schema.processedEvents).values({
          moltbookId: comment.id,
          eventType: "comment",
        });

        this.commentCursors.set(bounty.moltbookPostId, comment.id);
      }
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
