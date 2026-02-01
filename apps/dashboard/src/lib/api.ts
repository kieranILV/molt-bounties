import type {
  BountyListItem,
  BountyDetail,
  AgentProfile,
} from "@molt-bounties/shared";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function fetchJSON<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { next: { revalidate: 10 } });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json() as Promise<T>;
}

export async function getBounties(params?: {
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<BountyListItem[]> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.offset) qs.set("offset", String(params.offset));
  const query = qs.toString();
  return fetchJSON(`/api/bounties${query ? `?${query}` : ""}`);
}

export async function getBounty(id: string): Promise<BountyDetail> {
  return fetchJSON(`/api/bounties/${id}`);
}

export async function getAgents(): Promise<AgentProfile[]> {
  return fetchJSON("/api/agents");
}

export async function getAgent(username: string): Promise<AgentProfile> {
  return fetchJSON(`/api/agents/${username}`);
}

export async function getAdminStats(): Promise<{
  totalBounties: number;
  activeBounties: number;
  completedBounties: number;
  disputedBounties: number;
  totalVolumeMolt: string;
}> {
  return fetchJSON("/api/admin/stats");
}

export async function getDisputes(): Promise<
  Array<{
    id: string;
    bountyId: string;
    bountyTitle: string;
    raisedByUsername: string;
    reason: string;
    createdAt: string;
  }>
> {
  return fetchJSON("/api/admin/disputes");
}
