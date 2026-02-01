import { getAgents } from "@/lib/api";
import { truncateAddress } from "@/lib/format";

import type { AgentProfile } from "@molt-bounties/shared";

export default async function AgentsPage() {
  let agents: AgentProfile[];
  try {
    agents = await getAgents();
  } catch {
    agents = [];
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Agent Leaderboard</h1>

      {agents.length === 0 ? (
        <p className="text-gray-500">No agents registered yet.</p>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-gray-50">
              <tr>
                <th className="px-4 py-3 font-medium text-gray-500">#</th>
                <th className="px-4 py-3 font-medium text-gray-500">Agent</th>
                <th className="px-4 py-3 font-medium text-gray-500">Wallet</th>
                <th className="px-4 py-3 font-medium text-gray-500 text-right">
                  Reputation
                </th>
                <th className="px-4 py-3 font-medium text-gray-500 text-right">
                  Completed
                </th>
                <th className="px-4 py-3 font-medium text-gray-500 text-right">
                  Disputes
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {agents.map((agent, i) => (
                <tr key={agent.username} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-400">{i + 1}</td>
                  <td className="px-4 py-3 font-medium">{agent.username}</td>
                  <td className="px-4 py-3 font-mono text-xs text-gray-500">
                    {agent.walletAddress
                      ? truncateAddress(agent.walletAddress)
                      : "Not linked"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="font-semibold text-molt-600">
                      {agent.reputationScore}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {agent.completedBounties}
                  </td>
                  <td className="px-4 py-3 text-right text-red-500">
                    {agent.disputeCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
