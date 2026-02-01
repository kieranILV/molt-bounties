import { eq } from "drizzle-orm";
import type { Database } from "../db";
import { schema } from "../db";
import type { ChainRelay } from "../services/chain-relay";

/**
 * Checks for expired bounties and triggers refunds.
 * Run this on a cron schedule (e.g., every 5 minutes).
 */
export async function processExpiredBounties(
  db: Database,
  chain: ChainRelay
): Promise<number> {
  const now = new Date();

  const expiredBounties = await db.query.bounties.findMany({
    where: (b, { and, lt, inArray }) =>
      and(
        inArray(b.status, ["open", "claimed"]),
        lt(b.expiresAt, now)
      ),
  });

  let processed = 0;

  for (const bounty of expiredBounties) {
    try {
      if (bounty.onChainId !== null) {
        await chain.expireBounty(bounty.onChainId);
      }

      await db
        .update(schema.bounties)
        .set({ status: "expired", updatedAt: new Date() })
        .where(eq(schema.bounties.id, bounty.id));

      console.log(`[Expiry] Expired bounty ${bounty.id} (${bounty.title})`);
      processed++;
    } catch (err) {
      console.error(`[Expiry] Failed to expire bounty ${bounty.id}:`, err);
    }
  }

  return processed;
}
