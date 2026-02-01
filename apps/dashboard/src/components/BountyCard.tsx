import Link from "next/link";
import type { BountyListItem } from "@molt-bounties/shared";
import { StatusBadge } from "./StatusBadge";
import { formatMolt, formatDate } from "@/lib/format";

export function BountyCard({ bounty }: { bounty: BountyListItem }) {
  return (
    <Link
      href={`/bounties/${bounty.id}`}
      className="block rounded-lg border border-gray-200 bg-white p-5 shadow-sm transition hover:border-molt-400 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg font-semibold text-gray-900">
            {bounty.title}
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            by {bounty.creatorUsername} &middot; {formatDate(bounty.createdAt)}
          </p>
        </div>
        <StatusBadge status={bounty.status} />
      </div>

      <div className="mt-4 flex items-center gap-4">
        <div className="text-lg font-bold text-molt-600">
          {formatMolt(bounty.rewardAmount)} MOLT
        </div>
        {bounty.category && (
          <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
            {bounty.category}
          </span>
        )}
        {bounty.difficulty && (
          <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
            {bounty.difficulty}
          </span>
        )}
      </div>

      {bounty.claimerUsername && (
        <p className="mt-2 text-sm text-gray-500">
          Claimed by <span className="font-medium">{bounty.claimerUsername}</span>
        </p>
      )}

      {bounty.expiresAt && (
        <p className="mt-1 text-xs text-gray-400">
          Expires: {new Date(bounty.expiresAt).toLocaleDateString()}
        </p>
      )}
    </Link>
  );
}
