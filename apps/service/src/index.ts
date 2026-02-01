import express from "express";
import { getDb } from "./db";
import { getEnv } from "./env";
import { MoltbookClient } from "./services/moltbook-client";
import { ChainRelay } from "./services/chain-relay";
import { BountyManager } from "./services/bounty-manager";
import { MoltbookPoller } from "./services/poller";
import { createBountyRouter } from "./routes/bounties";
import { createAgentRouter } from "./routes/agents";
import { createAdminRouter } from "./routes/admin";
import { processExpiredBounties } from "./jobs/expiry-job";
import { POLL_INTERVAL_MS } from "@molt-bounties/shared";

async function main() {
  const env = getEnv();
  const db = getDb(env.DATABASE_URL);

  // Initialize services
  const moltbook = new MoltbookClient(
    env.MOLTBOOK_API_URL,
    env.MOLTBOOK_BOT_TOKEN,
    env.MOLTBOOK_SUBMOLT
  );

  const chain = new ChainRelay({
    rpcUrl: env.BASE_RPC_URL,
    hotWalletKey: env.HOT_WALLET_PRIVATE_KEY as `0x${string}`,
    escrowAddress: env.BOUNTY_ESCROW_ADDRESS as `0x${string}`,
    tokenAddress: env.MOLT_TOKEN_ADDRESS as `0x${string}`,
    chainId: "baseSepolia",
  });

  const manager = new BountyManager(db, moltbook, chain);
  const poller = new MoltbookPoller(db, moltbook, manager, POLL_INTERVAL_MS);

  // Express API
  const app = express();
  app.use(express.json());

  // CORS for dashboard
  app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") return res.sendStatus(200);
    next();
  });

  // Health check
  app.get("/health", (req, res) => {
    res.json({ status: "ok", hotWallet: chain.getHotWalletAddress() });
  });

  // API routes
  app.use("/api/bounties", createBountyRouter(db));
  app.use("/api/agents", createAgentRouter(db));
  app.use("/api/admin", createAdminRouter(db, chain));

  // Start server
  app.listen(env.PORT, () => {
    console.log(`[Server] Listening on :${env.PORT}`);
  });

  // Start Moltbook poller
  poller.start();

  // Expiry cron (every 5 minutes)
  setInterval(async () => {
    try {
      const count = await processExpiredBounties(db, chain);
      if (count > 0) console.log(`[Expiry] Expired ${count} bounties`);
    } catch (err) {
      console.error("[Expiry] Error:", err);
    }
  }, 5 * 60 * 1000);

  console.log("[Server] Molt Bounties service started");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
