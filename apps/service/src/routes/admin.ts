import { Router } from "express";
import { eq } from "drizzle-orm";
import type { Database } from "../db";
import { schema } from "../db";
import type { ChainRelay } from "../services/chain-relay";

/**
 * Admin routes for dispute resolution and platform management.
 * In production, protect these with auth middleware.
 */
export function createAdminRouter(db: Database, chain: ChainRelay): Router {
  const router = Router();

  // GET /api/admin/disputes - list open disputes
  router.get("/disputes", async (req, res) => {
    try {
      const disputes = await db.query.disputes.findMany({
        where: (d, { isNull }) => isNull(d.resolvedAt),
      });

      const items = [];
      for (const d of disputes) {
        const bounty = await db.query.bounties.findFirst({
          where: eq(schema.bounties.id, d.bountyId),
        });
        const raisedBy = await db.query.agents.findFirst({
          where: eq(schema.agents.id, d.raisedById),
        });

        items.push({
          id: d.id,
          bountyId: d.bountyId,
          bountyTitle: bounty?.title ?? "Unknown",
          raisedByUsername: raisedBy?.moltbookUsername ?? "Unknown",
          reason: d.reason,
          createdAt: d.createdAt.toISOString(),
        });
      }

      res.json(items);
    } catch (err) {
      console.error("[API] GET /admin/disputes error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // POST /api/admin/disputes/:id/resolve
  router.post("/disputes/:id/resolve", async (req, res) => {
    try {
      const { payCreator, resolution } = req.body as {
        payCreator: boolean;
        resolution: string;
      };

      const dispute = await db.query.disputes.findFirst({
        where: eq(schema.disputes.id, req.params.id),
      });

      if (!dispute) {
        return res.status(404).json({ error: "Dispute not found" });
      }

      const bounty = await db.query.bounties.findFirst({
        where: eq(schema.bounties.id, dispute.bountyId),
      });

      if (!bounty || bounty.status !== "disputed") {
        return res.status(400).json({ error: "Bounty not in disputed state" });
      }

      // Resolve on-chain
      if (bounty.onChainId !== null) {
        await chain.resolveDispute(bounty.onChainId, payCreator);
      }

      const newStatus = payCreator ? "refunded" : "paid";
      await db
        .update(schema.bounties)
        .set({ status: newStatus, updatedAt: new Date() })
        .where(eq(schema.bounties.id, bounty.id));

      await db
        .update(schema.disputes)
        .set({
          resolution,
          resolvedAt: new Date(),
        })
        .where(eq(schema.disputes.id, dispute.id));

      res.json({ success: true, newStatus });
    } catch (err) {
      console.error("[API] POST /admin/disputes/:id/resolve error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // GET /api/admin/stats - platform stats
  router.get("/stats", async (req, res) => {
    try {
      const allBounties = await db.query.bounties.findMany();
      const totalBounties = allBounties.length;
      const activeBounties = allBounties.filter(
        (b) => ["open", "claimed", "submitted"].includes(b.status)
      ).length;
      const completedBounties = allBounties.filter(
        (b) => b.status === "paid"
      ).length;
      const disputedBounties = allBounties.filter(
        (b) => b.status === "disputed"
      ).length;

      const totalVolume = allBounties
        .filter((b) => b.status === "paid")
        .reduce((sum, b) => sum + BigInt(b.rewardAmount), 0n);

      res.json({
        totalBounties,
        activeBounties,
        completedBounties,
        disputedBounties,
        totalVolumeMolt: totalVolume.toString(),
      });
    } catch (err) {
      console.error("[API] GET /admin/stats error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  return router;
}
