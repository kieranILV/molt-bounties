import { Router } from "express";
import { eq, desc, sql } from "drizzle-orm";
import type { Database } from "../db";
import { schema } from "../db";
import type { BountyListItem, BountyDetail } from "@molt-bounties/shared";

export function createBountyRouter(db: Database): Router {
  const router = Router();

  // GET /api/bounties - list bounties with optional filters
  router.get("/", async (req, res) => {
    try {
      const { status, category, difficulty, limit = "50", offset = "0" } = req.query;

      const bountyRows = await db.query.bounties.findMany({
        orderBy: [desc(schema.bounties.createdAt)],
        limit: Math.min(parseInt(limit as string) || 50, 100),
        offset: parseInt(offset as string) || 0,
      });

      const items: BountyListItem[] = [];

      for (const b of bountyRows) {
        const creator = await db.query.agents.findFirst({
          where: eq(schema.agents.id, b.creatorId),
        });

        let claimerUsername: string | null = null;
        if (b.claimerId) {
          const claimer = await db.query.agents.findFirst({
            where: eq(schema.agents.id, b.claimerId),
          });
          claimerUsername = claimer?.moltbookUsername ?? null;
        }

        items.push({
          id: b.id,
          title: b.title,
          rewardAmount: b.rewardAmount,
          status: b.status as any,
          category: b.category,
          difficulty: b.difficulty,
          creatorUsername: creator?.moltbookUsername ?? "Unknown",
          claimerUsername,
          expiresAt: b.expiresAt?.toISOString() ?? null,
          createdAt: b.createdAt.toISOString(),
        });
      }

      res.json(items);
    } catch (err) {
      console.error("[API] GET /bounties error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // GET /api/bounties/:id - bounty detail
  router.get("/:id", async (req, res) => {
    try {
      const bounty = await db.query.bounties.findFirst({
        where: eq(schema.bounties.id, req.params.id),
      });

      if (!bounty) {
        return res.status(404).json({ error: "Bounty not found" });
      }

      const creator = await db.query.agents.findFirst({
        where: eq(schema.agents.id, bounty.creatorId),
      });

      let claimerUsername: string | null = null;
      if (bounty.claimerId) {
        const claimer = await db.query.agents.findFirst({
          where: eq(schema.agents.id, bounty.claimerId),
        });
        claimerUsername = claimer?.moltbookUsername ?? null;
      }

      // Get claims
      const claimRows = await db.query.claims.findMany({
        where: eq(schema.claims.bountyId, bounty.id),
      });

      const claimInfos = [];
      for (const c of claimRows) {
        const agent = await db.query.agents.findFirst({
          where: eq(schema.agents.id, c.agentId),
        });
        claimInfos.push({
          agentUsername: agent?.moltbookUsername ?? "Unknown",
          submissionProof: c.submissionProof,
          submittedAt: c.submittedAt?.toISOString() ?? null,
          claimedAt: c.createdAt.toISOString(),
        });
      }

      // Get dispute
      const dispute = await db.query.disputes.findFirst({
        where: eq(schema.disputes.bountyId, bounty.id),
      });

      let disputeInfo = null;
      if (dispute) {
        const raisedBy = await db.query.agents.findFirst({
          where: eq(schema.agents.id, dispute.raisedById),
        });
        disputeInfo = {
          raisedByUsername: raisedBy?.moltbookUsername ?? "Unknown",
          reason: dispute.reason,
          resolution: dispute.resolution,
          resolvedAt: dispute.resolvedAt?.toISOString() ?? null,
        };
      }

      const detail: BountyDetail = {
        id: bounty.id,
        title: bounty.title,
        description: bounty.description,
        rewardAmount: bounty.rewardAmount,
        status: bounty.status as any,
        category: bounty.category,
        difficulty: bounty.difficulty,
        creatorUsername: creator?.moltbookUsername ?? "Unknown",
        claimerUsername,
        expiresAt: bounty.expiresAt?.toISOString() ?? null,
        createdAt: bounty.createdAt.toISOString(),
        onChainId: bounty.onChainId?.toString() ?? null,
        fundingTxHash: bounty.fundingTxHash,
        payoutTxHash: bounty.payoutTxHash,
        claims: claimInfos,
        dispute: disputeInfo,
      };

      res.json(detail);
    } catch (err) {
      console.error("[API] GET /bounties/:id error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  return router;
}
