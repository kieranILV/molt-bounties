/**
 * Format a MOLT amount from wei (18 decimals) to human-readable.
 */
export function formatMolt(weiStr: string): string {
  const wei = BigInt(weiStr);
  const whole = wei / BigInt(1e18);
  return whole.toLocaleString();
}

/**
 * Format a date string to relative time or short date.
 */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  const now = Date.now();
  const diff = now - d.getTime();

  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  if (diff < 604_800_000) return `${Math.floor(diff / 86_400_000)}d ago`;

  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/**
 * Truncate an address for display.
 */
export function truncateAddress(addr: string): string {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}
