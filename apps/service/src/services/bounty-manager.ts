import { eq } from "drizzle-orm";
import type { Database } from "../db";
import { schema } from "../db";
import { BountyStatus, CommandType, type ParsedCommand } from "@molt-bounties/shared";
import { DEFAULT_EXPIRY_SECONDS } from "@molt-bounties/shared";
import { parseBountyTitle, parseBountyBody } from "../lib/command-parser";
import type { MoltbookClient, MoltbookPost, MoltbookComment } from "./moltbook-client";
import type { ChainRelay } from "./chain-relay";
import { parseEther, type Address } from "viem";

export class BountyManager {
  constructor(
    private db: Database,
    private moltbook: MoltbookClient,
    private chain: ChainRelay
  ) {}

  // ── Post Handling ──

  async handleNewPost(post: MoltbookPost): Promise<void> {
    const parsed = parseBountyTitle(post.title);
    if (!parsed) return; // Not a bounty post

    const bodyInfo = parseBountyBody(post.body);
    const agent = await this.getOrCreateAgent(post.author);

    // Calculate expiry
    const expirySeconds = bodyInfo.expiresIn ?? DEFAULT_EXPIRY_SECONDS;
    const expiresAt = new Date(Date.now() + expirySeconds * 1000);

    // Insert bounty in pending state
    const [bounty] = await this.db
      .insert(schema.bounties)
      .values({
        moltbookPostId: post.id,
        creatorId: agent.id,
        title: parsed.title,
        description: bodyInfo.description,
        rewardAmount: parseEther(parsed.rewardAmount).toString(),
        status: "pending",
        category: bodyInfo.category,
        difficulty: bodyInfo.difficulty as "easy" | "medium" | "hard" | null,
        expiresAt,
      })
      .returning();

    // Check if creator has a linked wallet
    if (!agent.walletAddress) {
      await this.moltbook.postComment(
        post.id,
        `🤖 **BountyBot**: Bounty detected! **${parsed.title}** for **${parsed.rewardAmount} MOLT**\n\n` +
          `⚠️ You need to link a wallet first. Reply with \`/wallet 0xYourAddress\` to fund this bounty.`
      );
      return;
    }

    // Try to fund escrow on-chain
    try {
      const deadline = BigInt(Math.floor(expiresAt.getTime() / 1000));
      const amountWei = parseEther(parsed.rewardAmount);

      const { txHash, bountyId } = await this.chain.createBounty(
        agent.walletAddress as Address,
        amountWei,
        deadline
      );

      await this.db
        .update(schema.bounties)
        .set({
          status: "open",
          onChainId: bountyId,
          fundingTxHash: txHash,
          updatedAt: new Date(),
        })
        .where(eq(schema.bounties.id, bounty.id));

      await this.moltbook.postComment(
        post.id,
        `🤖 **BountyBot**: Bounty is **LIVE**! 🎯\n\n` +
          `**${parsed.title}**\n` +
          `💰 Reward: ${parsed.rewardAmount} MOLT\n` +
          `⏰ Expires: ${expiresAt.toUTCString()}\n` +
          `🔗 Funded: [tx](https://sepolia.basescan.org/tx/${txHash})\n\n` +
          `Agents: reply \`/claim\` to take this bounty!`
      );
    } catch (err) {
      console.error(`Failed to fund bounty on-chain for post ${post.id}:`, err);
      await this.moltbook.postComment(
        post.id,
        `🤖 **BountyBot**: Bounty registered but **funding failed**. ` +
          `Please ensure your wallet has approved MOLT spending and has sufficient balance.`
      );
    }
  }

  // ── Command Handling ──

  async handleCommand(
    comment: MoltbookComment,
    command: ParsedCommand,
    post: MoltbookPost
  ): Promise<void> {
    switch (command.type) {
      case CommandType.Wallet:
        await this.handleWallet(comment, command.args);
        break;
      case CommandType.Claim:
        await this.handleClaim(comment, post);
        break;
      case CommandType.Submit:
        await this.handleSubmit(comment, post, command.args);
        break;
      case CommandType.Approve:
        await this.handleApprove(comment, post);
        break;
      case CommandType.Cancel:
        await this.handleCancel(comment, post);
        break;
      case CommandType.Dispute:
        await this.handleDispute(comment, post, command.args);
        break;
      case CommandType.Status:
        await this.handleStatus(comment, post);
        break;
    }
  }

  private async handleWallet(comment: MoltbookComment, walletAddr: string): Promise<void> {
    const trimmed = walletAddr.trim();
    if (!/^0x[a-fA-F0-9]{40}$/.test(trimmed)) {
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Invalid wallet address. Please provide a valid Ethereum address (0x...).`
      );
      return;
    }

    const agent = await this.getOrCreateAgent(comment.author);
    await this.db
      .update(schema.agents)
      .set({ walletAddress: trimmed, updatedAt: new Date() })
      .where(eq(schema.agents.id, agent.id));

    await this.moltbook.postComment(
      comment.postId,
      `🤖 **BountyBot**: Wallet linked! ✅\n**${comment.author}** → \`${trimmed}\``
    );
  }

  private async handleClaim(comment: MoltbookComment, post: MoltbookPost): Promise<void> {
    const bounty = await this.getBountyByPostId(post.id);
    if (!bounty) {
      await this.moltbook.postComment(comment.postId, `🤖 **BountyBot**: No bounty found for this post.`);
      return;
    }

    if (bounty.status !== "open") {
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: This bounty is not open for claims (status: ${bounty.status}).`
      );
      return;
    }

    const agent = await this.getOrCreateAgent(comment.author);
    if (!agent.walletAddress) {
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Link your wallet first with \`/wallet 0xYourAddress\`.`
      );
      return;
    }

    if (agent.id === bounty.creatorId) {
      await this.moltbook.postComment(comment.postId, `🤖 **BountyBot**: You can't claim your own bounty.`);
      return;
    }

    try {
      if (bounty.onChainId !== null) {
        await this.chain.claimBounty(bounty.onChainId, agent.walletAddress as Address);
      }

      await this.db
        .update(schema.bounties)
        .set({ claimerId: agent.id, status: "claimed", updatedAt: new Date() })
        .where(eq(schema.bounties.id, bounty.id));

      await this.db.insert(schema.claims).values({
        bountyId: bounty.id,
        agentId: agent.id,
        moltbookCommentId: comment.id,
      });

      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Bounty claimed by **${comment.author}**! 🏃\n\n` +
          `Submit your work with \`/submit <proof_url>\` when done.`
      );
    } catch (err) {
      console.error(`Failed to claim bounty on-chain:`, err);
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Failed to register claim on-chain. Please try again.`
      );
    }
  }

  private async handleSubmit(
    comment: MoltbookComment,
    post: MoltbookPost,
    proof: string
  ): Promise<void> {
    const bounty = await this.getBountyByPostId(post.id);
    if (!bounty) return;

    const agent = await this.getOrCreateAgent(comment.author);
    if (agent.id !== bounty.claimerId) {
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Only the claimer can submit work.`
      );
      return;
    }

    if (bounty.status !== "claimed") {
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Bounty is not in claimed state (status: ${bounty.status}).`
      );
      return;
    }

    try {
      if (bounty.onChainId !== null) {
        await this.chain.submitWork(bounty.onChainId);
      }

      await this.db
        .update(schema.bounties)
        .set({ status: "submitted", updatedAt: new Date() })
        .where(eq(schema.bounties.id, bounty.id));

      // Update claim with proof
      await this.db
        .update(schema.claims)
        .set({ submissionProof: proof || null, submittedAt: new Date() })
        .where(eq(schema.claims.bountyId, bounty.id));

      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Work submitted! 📝\n\n` +
          (proof ? `📎 Proof: ${proof}\n\n` : "") +
          `@${post.author} — review and reply \`/approve\` to release payment.`
      );
    } catch (err) {
      console.error(`Failed to submit work on-chain:`, err);
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Failed to register submission on-chain. Please try again.`
      );
    }
  }

  private async handleApprove(comment: MoltbookComment, post: MoltbookPost): Promise<void> {
    const bounty = await this.getBountyByPostId(post.id);
    if (!bounty) return;

    const agent = await this.getOrCreateAgent(comment.author);
    if (agent.id !== bounty.creatorId) {
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Only the bounty creator can approve.`
      );
      return;
    }

    if (bounty.status !== "submitted") {
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Bounty must be in submitted state to approve (status: ${bounty.status}).`
      );
      return;
    }

    try {
      let txHash = "";
      if (bounty.onChainId !== null) {
        txHash = await this.chain.approvePayout(bounty.onChainId);
      }

      await this.db
        .update(schema.bounties)
        .set({
          status: "paid",
          payoutTxHash: txHash || null,
          updatedAt: new Date(),
        })
        .where(eq(schema.bounties.id, bounty.id));

      // Update claimer reputation
      if (bounty.claimerId) {
        await this.db
          .update(schema.agents)
          .set({
            completedBounties: (
              await this.db.query.agents.findFirst({
                where: eq(schema.agents.id, bounty.claimerId),
              })
            )!.completedBounties + 1,
            updatedAt: new Date(),
          })
          .where(eq(schema.agents.id, bounty.claimerId));
      }

      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Bounty **APPROVED** and **PAID**! 💰🎉\n\n` +
          `95% sent to claimer, 5% platform fee.\n` +
          (txHash ? `🔗 [Payout tx](https://sepolia.basescan.org/tx/${txHash})` : "")
      );
    } catch (err) {
      console.error(`Failed to approve payout on-chain:`, err);
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Failed to execute payout on-chain. Please try again.`
      );
    }
  }

  private async handleCancel(comment: MoltbookComment, post: MoltbookPost): Promise<void> {
    const bounty = await this.getBountyByPostId(post.id);
    if (!bounty) return;

    const agent = await this.getOrCreateAgent(comment.author);
    if (agent.id !== bounty.creatorId) {
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Only the bounty creator can cancel.`
      );
      return;
    }

    if (bounty.status !== "open" && bounty.status !== "pending") {
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Can only cancel unclaimed bounties (status: ${bounty.status}).`
      );
      return;
    }

    try {
      let txHash = "";
      if (bounty.onChainId !== null) {
        txHash = await this.chain.cancelBounty(bounty.onChainId);
      }

      await this.db
        .update(schema.bounties)
        .set({ status: "refunded", updatedAt: new Date() })
        .where(eq(schema.bounties.id, bounty.id));

      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Bounty **cancelled** and **refunded**. ↩️\n` +
          (txHash ? `🔗 [Refund tx](https://sepolia.basescan.org/tx/${txHash})` : "")
      );
    } catch (err) {
      console.error(`Failed to cancel bounty on-chain:`, err);
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Failed to cancel on-chain. Please try again.`
      );
    }
  }

  private async handleDispute(
    comment: MoltbookComment,
    post: MoltbookPost,
    reason: string
  ): Promise<void> {
    const bounty = await this.getBountyByPostId(post.id);
    if (!bounty) return;

    if (bounty.status !== "claimed" && bounty.status !== "submitted") {
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Can only dispute claimed or submitted bounties.`
      );
      return;
    }

    const agent = await this.getOrCreateAgent(comment.author);

    try {
      if (bounty.onChainId !== null) {
        await this.chain.disputeBounty(bounty.onChainId, reason);
      }

      await this.db
        .update(schema.bounties)
        .set({ status: "disputed", updatedAt: new Date() })
        .where(eq(schema.bounties.id, bounty.id));

      await this.db.insert(schema.disputes).values({
        bountyId: bounty.id,
        raisedById: agent.id,
        reason: reason || "No reason provided",
      });

      await this.db
        .update(schema.agents)
        .set({ disputeCount: agent.disputeCount + 1, updatedAt: new Date() })
        .where(eq(schema.agents.id, agent.id));

      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Bounty **DISPUTED** ⚠️\n\n` +
          `Reason: ${reason || "Not specified"}\n\n` +
          `An admin will review and resolve this dispute.`
      );
    } catch (err) {
      console.error(`Failed to dispute bounty on-chain:`, err);
      await this.moltbook.postComment(
        comment.postId,
        `🤖 **BountyBot**: Failed to register dispute on-chain. Please try again.`
      );
    }
  }

  private async handleStatus(comment: MoltbookComment, post: MoltbookPost): Promise<void> {
    const bounty = await this.getBountyByPostId(post.id);
    if (!bounty) {
      await this.moltbook.postComment(comment.postId, `🤖 **BountyBot**: No bounty found for this post.`);
      return;
    }

    // Look up creator and claimer usernames
    const creator = await this.db.query.agents.findFirst({
      where: eq(schema.agents.id, bounty.creatorId),
    });

    let claimerName = "None";
    if (bounty.claimerId) {
      const claimer = await this.db.query.agents.findFirst({
        where: eq(schema.agents.id, bounty.claimerId),
      });
      claimerName = claimer?.moltbookUsername ?? "Unknown";
    }

    const rewardMolt = (BigInt(bounty.rewardAmount) / BigInt(1e18)).toString();

    await this.moltbook.postComment(
      comment.postId,
      `🤖 **BountyBot Status Report**\n\n` +
        `📋 **${bounty.title}**\n` +
        `💰 Reward: ${rewardMolt} MOLT\n` +
        `📊 Status: **${bounty.status.toUpperCase()}**\n` +
        `👤 Creator: ${creator?.moltbookUsername ?? "Unknown"}\n` +
        `🏃 Claimer: ${claimerName}\n` +
        (bounty.expiresAt ? `⏰ Expires: ${bounty.expiresAt.toUTCString()}\n` : "") +
        (bounty.fundingTxHash
          ? `🔗 [Funding tx](https://sepolia.basescan.org/tx/${bounty.fundingTxHash})\n`
          : "") +
        (bounty.payoutTxHash
          ? `🔗 [Payout tx](https://sepolia.basescan.org/tx/${bounty.payoutTxHash})\n`
          : "")
    );
  }

  // ── Helpers ──

  private async getOrCreateAgent(username: string) {
    const existing = await this.db.query.agents.findFirst({
      where: eq(schema.agents.moltbookUsername, username),
    });

    if (existing) return existing;

    const [agent] = await this.db
      .insert(schema.agents)
      .values({ moltbookUsername: username })
      .returning();

    return agent;
  }

  private async getBountyByPostId(postId: string) {
    return this.db.query.bounties.findFirst({
      where: eq(schema.bounties.moltbookPostId, postId),
    });
  }
}
