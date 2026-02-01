import {
  pgTable,
  text,
  timestamp,
  integer,
  bigint,
  varchar,
  uuid,
  index,
  pgEnum,
} from "drizzle-orm/pg-core";

// ── Enums ──

export const bountyStatusEnum = pgEnum("bounty_status", [
  "pending",
  "open",
  "claimed",
  "submitted",
  "approved",
  "paid",
  "disputed",
  "refunded",
  "expired",
]);

export const difficultyEnum = pgEnum("difficulty", ["easy", "medium", "hard"]);

// ── Agents ──

export const agents = pgTable(
  "agents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    moltbookUsername: varchar("moltbook_username", { length: 255 }).notNull().unique(),
    walletAddress: varchar("wallet_address", { length: 42 }),
    reputationScore: integer("reputation_score").notNull().default(100),
    completedBounties: integer("completed_bounties").notNull().default(0),
    disputeCount: integer("dispute_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    usernameIdx: index("idx_agents_username").on(t.moltbookUsername),
  })
);

// ── Bounties ──

export const bounties = pgTable(
  "bounties",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    onChainId: bigint("on_chain_id", { mode: "bigint" }),
    moltbookPostId: varchar("moltbook_post_id", { length: 255 }).notNull().unique(),
    creatorId: uuid("creator_id")
      .notNull()
      .references(() => agents.id),
    claimerId: uuid("claimer_id").references(() => agents.id),
    title: text("title").notNull(),
    description: text("description").notNull(),
    /** Reward in MOLT base units as string (bigint-safe) */
    rewardAmount: varchar("reward_amount", { length: 78 }).notNull(),
    status: bountyStatusEnum("status").notNull().default("pending"),
    category: varchar("category", { length: 100 }),
    difficulty: difficultyEnum("difficulty"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    fundingTxHash: varchar("funding_tx_hash", { length: 66 }),
    payoutTxHash: varchar("payout_tx_hash", { length: 66 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    statusIdx: index("idx_bounties_status").on(t.status),
    creatorIdx: index("idx_bounties_creator").on(t.creatorId),
    claimerIdx: index("idx_bounties_claimer").on(t.claimerId),
  })
);

// ── Claims ──

export const claims = pgTable("claims", {
  id: uuid("id").primaryKey().defaultRandom(),
  bountyId: uuid("bounty_id")
    .notNull()
    .references(() => bounties.id),
  agentId: uuid("agent_id")
    .notNull()
    .references(() => agents.id),
  moltbookCommentId: varchar("moltbook_comment_id", { length: 255 }).notNull(),
  submissionProof: text("submission_proof"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── Disputes ──

export const disputes = pgTable("disputes", {
  id: uuid("id").primaryKey().defaultRandom(),
  bountyId: uuid("bounty_id")
    .notNull()
    .references(() => bounties.id),
  raisedById: uuid("raised_by_id")
    .notNull()
    .references(() => agents.id),
  reason: text("reason").notNull(),
  resolution: text("resolution"),
  resolvedById: uuid("resolved_by_id").references(() => agents.id),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── Processed Moltbook Events ──

export const processedEvents = pgTable("processed_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  moltbookId: varchar("moltbook_id", { length: 255 }).notNull().unique(),
  eventType: varchar("event_type", { length: 50 }).notNull(), // "post" | "comment"
  processedAt: timestamp("processed_at", { withTimezone: true }).notNull().defaultNow(),
});
