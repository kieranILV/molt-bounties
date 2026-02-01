import { getAdminStats, getDisputes } from "@/lib/api";
import { formatMolt, formatDate } from "@/lib/format";

type DisputeItem = Awaited<ReturnType<typeof getDisputes>>[number];

export default async function AdminPage() {
  let stats: Awaited<ReturnType<typeof getAdminStats>>;
  let disputes: DisputeItem[];
  try {
    [stats, disputes] = await Promise.all([getAdminStats(), getDisputes()]);
  } catch {
    stats = {
      totalBounties: 0,
      activeBounties: 0,
      completedBounties: 0,
      disputedBounties: 0,
      totalVolumeMolt: "0",
    };
    disputes = [];
  }

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">Admin Panel</h1>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Total Bounties" value={stats.totalBounties} />
        <StatCard label="Active" value={stats.activeBounties} color="green" />
        <StatCard
          label="Completed"
          value={stats.completedBounties}
          color="blue"
        />
        <StatCard
          label="Disputed"
          value={stats.disputedBounties}
          color="red"
        />
      </div>

      <div className="rounded-lg border bg-white p-4">
        <p className="text-sm text-gray-500">Total Paid Volume</p>
        <p className="text-3xl font-bold text-molt-600">
          {formatMolt(stats.totalVolumeMolt)} MOLT
        </p>
      </div>

      {/* Open Disputes */}
      <div>
        <h2 className="mb-4 text-xl font-semibold">Open Disputes</h2>
        {disputes.length === 0 ? (
          <p className="text-gray-500">No open disputes.</p>
        ) : (
          <div className="space-y-3">
            {disputes.map((d) => (
              <div
                key={d.id}
                className="rounded-lg border border-red-200 bg-white p-4"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-medium">{d.bountyTitle}</p>
                    <p className="mt-1 text-sm text-gray-500">
                      Raised by {d.raisedByUsername} &middot;{" "}
                      {formatDate(d.createdAt)}
                    </p>
                  </div>
                  <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
                    OPEN
                  </span>
                </div>
                <p className="mt-2 text-sm text-gray-700">{d.reason}</p>
                <div className="mt-3 flex gap-2">
                  <button className="rounded bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700">
                    Pay Claimer
                  </button>
                  <button className="rounded bg-gray-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-700">
                    Refund Creator
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color?: string;
}) {
  const colorClass =
    color === "green"
      ? "text-green-600"
      : color === "blue"
        ? "text-blue-600"
        : color === "red"
          ? "text-red-600"
          : "text-gray-900";

  return (
    <div className="rounded-lg border bg-white p-4">
      <p className="text-sm text-gray-500">{label}</p>
      <p className={`text-3xl font-bold ${colorClass}`}>{value}</p>
    </div>
  );
}
