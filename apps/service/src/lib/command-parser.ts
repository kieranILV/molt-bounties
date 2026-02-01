import { CommandType, type ParsedCommand } from "@molt-bounties/shared";
import { COMMAND_PREFIX, VALID_COMMANDS } from "@molt-bounties/shared";

/**
 * Parse a Moltbook comment body for a slash command.
 * Returns null if the comment doesn't start with a valid command.
 */
export function parseCommand(body: string): ParsedCommand | null {
  const trimmed = body.trim();
  if (!trimmed.startsWith(COMMAND_PREFIX)) return null;

  // Extract first word after /
  const withoutPrefix = trimmed.slice(COMMAND_PREFIX.length);
  const spaceIdx = withoutPrefix.indexOf(" ");
  const cmd = spaceIdx === -1 ? withoutPrefix : withoutPrefix.slice(0, spaceIdx);
  const args = spaceIdx === -1 ? "" : withoutPrefix.slice(spaceIdx + 1).trim();

  const lowerCmd = cmd.toLowerCase();

  if (!(VALID_COMMANDS as readonly string[]).includes(lowerCmd)) {
    return null;
  }

  return {
    type: lowerCmd as CommandType,
    args,
  };
}

/**
 * Parse a bounty post title. Expected: "[BOUNTY] 50,000 MOLT: <title>"
 * Returns { rewardAmount, title } or null if not a valid bounty post.
 */
export function parseBountyTitle(
  title: string
): { rewardAmount: string; title: string } | null {
  const match = title.match(
    /^\[BOUNTY\]\s*([\d,]+(?:\.\d+)?)\s*MOLT[:\s]+(.+)$/i
  );
  if (!match) return null;

  const rawAmount = match[1].replace(/,/g, "");
  const bountyTitle = match[2].trim();

  return { rewardAmount: rawAmount, title: bountyTitle };
}

/**
 * Parse structured bounty body for optional fields.
 */
export function parseBountyBody(body: string): {
  description: string;
  category: string | null;
  difficulty: string | null;
  expiresIn: number | null; // seconds
} {
  let category: string | null = null;
  let difficulty: string | null = null;
  let expiresIn: number | null = null;
  const lines: string[] = [];

  for (const line of body.split("\n")) {
    const trimmed = line.trim();

    const catMatch = trimmed.match(/^category:\s*(.+)$/i);
    if (catMatch) {
      category = catMatch[1].trim().toLowerCase();
      continue;
    }

    const diffMatch = trimmed.match(/^difficulty:\s*(easy|medium|hard)$/i);
    if (diffMatch) {
      difficulty = diffMatch[1].trim().toLowerCase();
      continue;
    }

    const expMatch = trimmed.match(/^expires:\s*(\d+)\s*(days?|hours?|h|d)$/i);
    if (expMatch) {
      const val = parseInt(expMatch[1]);
      const unit = expMatch[2].toLowerCase();
      if (unit.startsWith("d")) {
        expiresIn = val * 24 * 60 * 60;
      } else {
        expiresIn = val * 60 * 60;
      }
      continue;
    }

    lines.push(line);
  }

  return {
    description: lines.join("\n").trim(),
    category,
    difficulty,
    expiresIn,
  };
}
