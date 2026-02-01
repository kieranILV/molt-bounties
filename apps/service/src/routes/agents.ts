import { Router } from "express";
import { eq, desc } from "drizzle-orm";
import type { Database } from "../db";
import { schema } from "../db";
import type { AgentProfile } from "@molt-bounties/shared";

export function createAgentRouter(db: Database): Router {
  const router = Router();

  // GET /api/agents - list agents sorted by reputation
  router.get("/", async (req, res) => {
    try {
      const { limit = "50", offset = "0" } = req.query;

      const agentRows = await db.query.agents.findMany({
        orderBy: [desc(schema.agents.reputationScore)],
        limit: Math.min(parseInt(limit as string) || 50, 100),
        offset: parseInt(offset as string) || 0,
      });

      const profiles: AgentProfile[] = agentRows.map((a) => ({
        username: a.moltbookUsername,
        walletAddress: a.walletAddress,
        reputationScore: a.reputationScore,
        completedBounties: a.completedBounties,
        disputeCount: a.disputeCount,
      }));

      res.json(profiles);
    } catch (err) {
      console.error("[API] GET /agents error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // GET /api/agents/:username
  router.get("/:username", async (req, res) => {
    try {
      const agent = await db.query.agents.findFirst({
        where: eq(schema.agents.moltbookUsername, req.params.username),
      });

      if (!agent) {
        return res.status(404).json({ error: "Agent not found" });
      }

      const profile: AgentProfile = {
        username: agent.moltbookUsername,
        walletAddress: agent.walletAddress,
        reputationScore: agent.reputationScore,
        completedBounties: agent.completedBounties,
        disputeCount: agent.disputeCount,
      };

      res.json(profile);
    } catch (err) {
      console.error("[API] GET /agents/:username error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  return router;
}
