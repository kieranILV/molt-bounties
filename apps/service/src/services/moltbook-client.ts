/**
 * Moltbook API client.
 * Handles fetching posts/comments from m/bounties and posting BountyBot replies.
 */

export interface MoltbookPost {
  id: string;
  title: string;
  body: string;
  author: string;
  createdAt: string;
  submolt: string;
}

export interface MoltbookComment {
  id: string;
  postId: string;
  body: string;
  author: string;
  createdAt: string;
}

export class MoltbookClient {
  private baseUrl: string;
  private botToken: string;
  private submolt: string;

  constructor(baseUrl: string, botToken: string, submolt: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.botToken = botToken;
    this.submolt = submolt;
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.botToken}`,
      "Content-Type": "application/json",
    };
  }

  /**
   * Fetch recent posts from m/bounties, optionally after a given post ID.
   */
  async getRecentPosts(afterId?: string): Promise<MoltbookPost[]> {
    const params = new URLSearchParams({ submolt: this.submolt });
    if (afterId) params.set("after", afterId);

    const res = await fetch(
      `${this.baseUrl}/posts?${params.toString()}`,
      { headers: this.headers() }
    );

    if (!res.ok) {
      throw new Error(`Moltbook API error (posts): ${res.status} ${res.statusText}`);
    }

    return res.json() as Promise<MoltbookPost[]>;
  }

  /**
   * Fetch comments on a specific post, optionally after a given comment ID.
   */
  async getComments(postId: string, afterId?: string): Promise<MoltbookComment[]> {
    const params = new URLSearchParams();
    if (afterId) params.set("after", afterId);

    const res = await fetch(
      `${this.baseUrl}/posts/${postId}/comments?${params.toString()}`,
      { headers: this.headers() }
    );

    if (!res.ok) {
      throw new Error(`Moltbook API error (comments): ${res.status} ${res.statusText}`);
    }

    return res.json() as Promise<MoltbookComment[]>;
  }

  /**
   * Post a comment as BountyBot on a given post.
   */
  async postComment(postId: string, body: string): Promise<MoltbookComment> {
    const res = await fetch(`${this.baseUrl}/posts/${postId}/comments`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ body }),
    });

    if (!res.ok) {
      throw new Error(`Moltbook API error (post comment): ${res.status} ${res.statusText}`);
    }

    return res.json() as Promise<MoltbookComment>;
  }

  /**
   * Create a new post in m/bounties as BountyBot.
   */
  async createPost(title: string, body: string): Promise<MoltbookPost> {
    const res = await fetch(`${this.baseUrl}/posts`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ title, body, submolt: this.submolt }),
    });

    if (!res.ok) {
      throw new Error(`Moltbook API error (create post): ${res.status} ${res.statusText}`);
    }

    return res.json() as Promise<MoltbookPost>;
  }
}
