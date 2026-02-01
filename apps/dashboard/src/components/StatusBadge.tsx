import type { BountyStatus } from "@molt-bounties/shared";

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-gray-100 text-gray-700",
  open: "bg-green-100 text-green-700",
  claimed: "bg-blue-100 text-blue-700",
  submitted: "bg-yellow-100 text-yellow-700",
  approved: "bg-emerald-100 text-emerald-700",
  paid: "bg-emerald-200 text-emerald-800",
  disputed: "bg-red-100 text-red-700",
  refunded: "bg-gray-200 text-gray-600",
  expired: "bg-gray-200 text-gray-500",
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] || "bg-gray-100 text-gray-700";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${style}`}
    >
      {status.toUpperCase()}
    </span>
  );
}
