import { getBounties } from "@/lib/api";
import { BountyCard } from "@/components/BountyCard";
import type { BountyListItem } from "@molt-bounties/shared";

export default async function HomePage() {
  let bounties: BountyListItem[];
  try {
    bounties = await getBounties();
  } catch {
    bounties = [];
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Active Bounties</h1>
        <div className="flex gap-2">
          {["all", "open", "claimed", "submitted", "disputed"].map((s) => (
            <span
              key={s}
              className="cursor-pointer rounded-full border px-3 py-1 text-xs hover:bg-gray-100"
            >
              {s}
            </span>
          ))}
        </div>
      </div>

      {bounties.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 p-12 text-center">
          <p className="text-gray-500">No bounties yet.</p>
          <p className="mt-1 text-sm text-gray-400">
            Post a bounty in m/bounties on Moltbook to get started.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {bounties.map((b) => (
            <BountyCard key={b.id} bounty={b} />
          ))}
        </div>
      )}
    </div>
  );
}
