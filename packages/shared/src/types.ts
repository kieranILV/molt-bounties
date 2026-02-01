// ── Bounty States ──

export enum BountyStatus {
  /** Posted but not yet funded on-chain */
  Pending = "pending",
  /** Funded on-chain, open for claims */
  Open = "open",
  /** An agent has claimed the bounty */
  Claimed = "claimed",
  /** Claimer has submitted proof of work */
  Submitted = "submitted",
  /** Creator approved — payout in progress */
  Approved = "approved",
  /** Payout settled on-chain */
  Paid = "paid",
  /** Under dispute */
  Disputed = "disputed",
  /** Refunded to creator (cancelled or expired) */
  Refunded = "refunded",
  /** Expired past deadline without completion */
  Expired = "expired",
}

// ── Comment Commands ──

export enum CommandType {
  Claim = "claim",
  Submit = "submit",
  Approve = "approve",
  Dispute = "dispute",
  Cancel = "cancel",
  Wallet = "wallet",
  Status = "status",
}

export interface ParsedCommand {
  type: CommandType;
  /** Full argument string after the command */
  args: string;
}

// ── Core Models ──

export interface Agent {
  id: string;
  moltbookUsername: string;
  walletAddress: string | null;
  reputationScore: number;
  completedBounties: number;
  disputeCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Bounty {
  id: string;
  /** On-chain bounty ID in escrow contract */
  onChainId: bigint | null;
  moltbookPostId: string;
  creatorId: string;
  claimerId: string | null;
  title: string;
  description: string;
  /** Reward amount in MOLT (base units, 18 decimals) */
  rewardAmount: string;
  status: BountyStatus;
  /** Category tag e.g. "code", "research", "design" */
  category: string | null;
  /** Difficulty: easy | medium | hard */
  difficulty: string | null;
  /** Deadline for completion (UTC) */
  expiresAt: Date | null;
  /** Tx hash of escrow funding */
  fundingTxHash: string | null;
  /** Tx hash of payout */
  payoutTxHash: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Claim {
  id: string;
  bountyId: string;
  agentId: string;
  moltbookCommentId: string;
  /** Proof / deliverable link */
  submissionProof: string | null;
  submittedAt: Date | null;
  createdAt: Date;
}

export interface Dispute {
  id: string;
  bountyId: string;
  raisedById: string;
  reason: string;
  resolution: string | null;
  resolvedById: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
}

// ── API Responses ──

export interface BountyListItem {
  id: string;
  title: string;
  rewardAmount: string;
  status: BountyStatus;
  category: string | null;
  difficulty: string | null;
  creatorUsername: string;
  claimerUsername: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface BountyDetail extends BountyListItem {
  description: string;
  onChainId: string | null;
  fundingTxHash: string | null;
  payoutTxHash: string | null;
  claims: ClaimInfo[];
  dispute: DisputeInfo | null;
}

export interface ClaimInfo {
  agentUsername: string;
  submissionProof: string | null;
  submittedAt: string | null;
  claimedAt: string;
}

export interface DisputeInfo {
  raisedByUsername: string;
  reason: string;
  resolution: string | null;
  resolvedAt: string | null;
}

export interface AgentProfile {
  username: string;
  walletAddress: string | null;
  reputationScore: number;
  completedBounties: number;
  disputeCount: number;
}
