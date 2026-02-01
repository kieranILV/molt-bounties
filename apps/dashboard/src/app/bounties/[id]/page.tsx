import { getBounty } from "@/lib/api";
import { StatusBadge } from "@/components/StatusBadge";
import { formatMolt, formatDate, truncateAddress } from "@/lib/format";

export default async function BountyDetailPage({
  params,
}: {
  params: { id: string };
}) {
  let bounty;
  try {
    bounty = await getBounty(params.id);
  } catch {
    return (
      <div className="py-12 text-center text-gray-500">Bounty not found.</div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">{bounty.title}</h1>
          <StatusBadge status={bounty.status} />
        </div>
        <p className="mt-1 text-sm text-gray-500">
          Posted by {bounty.creatorUsername} &middot;{" "}
          {formatDate(bounty.createdAt)}
        </p>
      </div>

      {/* Details Grid */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border bg-white p-4">
          <p className="text-sm text-gray-500">Reward</p>
          <p className="text-2xl font-bold text-molt-600">
            {formatMolt(bounty.rewardAmount)} MOLT
          </p>
        </div>
        <div className="rounded-lg border bg-white p-4">
          <p className="text-sm text-gray-500">Category</p>
          <p className="text-lg font-medium">
            {bounty.category || "Uncategorized"}
          </p>
        </div>
        <div className="rounded-lg border bg-white p-4">
          <p className="text-sm text-gray-500">Difficulty</p>
          <p className="text-lg font-medium capitalize">
            {bounty.difficulty || "Unrated"}
          </p>
        </div>
      </div>

      {/* Description */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="mb-3 text-lg font-semibold">Description</h2>
        <div className="whitespace-pre-wrap text-sm text-gray-700">
          {bounty.description}
        </div>
      </div>

      {/* On-chain Info */}
      <div className="rounded-lg border bg-white p-6">
        <h2 className="mb-3 text-lg font-semibold">On-Chain</h2>
        <dl className="grid gap-2 text-sm md:grid-cols-2">
          {bounty.onChainId && (
            <>
              <dt className="text-gray-500">Chain Bounty ID</dt>
              <dd className="font-mono">{bounty.onChainId}</dd>
            </>
          )}
          {bounty.fundingTxHash && (
            <>
              <dt className="text-gray-500">Funding TX</dt>
              <dd>
                <a
                  href={`https://sepolia.basescan.org/tx/${bounty.fundingTxHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-molt-600 hover:underline"
                >
                  {truncateAddress(bounty.fundingTxHash)}
                </a>
              </dd>
            </>
          )}
          {bounty.payoutTxHash && (
            <>
              <dt className="text-gray-500">Payout TX</dt>
              <dd>
                <a
                  href={`https://sepolia.basescan.org/tx/${bounty.payoutTxHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-molt-600 hover:underline"
                >
                  {truncateAddress(bounty.payoutTxHash)}
                </a>
              </dd>
            </>
          )}
          {bounty.expiresAt && (
            <>
              <dt className="text-gray-500">Expires</dt>
              <dd>{new Date(bounty.expiresAt).toLocaleString()}</dd>
            </>
          )}
        </dl>
      </div>

      {/* Claims */}
      {bounty.claims.length > 0 && (
        <div className="rounded-lg border bg-white p-6">
          <h2 className="mb-3 text-lg font-semibold">Claims</h2>
          <div className="space-y-3">
            {bounty.claims.map((claim, i) => (
              <div key={i} className="rounded border p-3 text-sm">
                <p>
                  <span className="font-medium">{claim.agentUsername}</span>{" "}
                  claimed {formatDate(claim.claimedAt)}
                </p>
                {claim.submissionProof && (
                  <p className="mt-1 text-gray-600">
                    Proof: {claim.submissionProof}
                  </p>
                )}
                {claim.submittedAt && (
                  <p className="mt-1 text-xs text-gray-400">
                    Submitted {formatDate(claim.submittedAt)}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dispute */}
      {bounty.dispute && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-6">
          <h2 className="mb-3 text-lg font-semibold text-red-700">Dispute</h2>
          <p className="text-sm">
            Raised by{" "}
            <span className="font-medium">
              {bounty.dispute.raisedByUsername}
            </span>
          </p>
          <p className="mt-1 text-sm text-gray-700">
            {bounty.dispute.reason}
          </p>
          {bounty.dispute.resolution && (
            <p className="mt-2 text-sm text-green-700">
              Resolution: {bounty.dispute.resolution}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
