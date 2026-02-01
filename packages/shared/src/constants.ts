/** MOLT token address on Base mainnet */
export const MOLT_TOKEN_ADDRESS = "0xB695559b26BB2c9703ef1935c37AeaE9526bab07" as const;

/** Platform fee in basis points (5% = 500 bps) */
export const PLATFORM_FEE_BPS = 500;

/** BPS denominator */
export const BPS_DENOMINATOR = 10_000;

/** Moltbook submolt for bounties */
export const BOUNTIES_SUBMOLT = "bounties";

/** Bounty post title prefix */
export const BOUNTY_PREFIX = "[BOUNTY]";

/** BountyBot username on Moltbook */
export const BOUNTY_BOT_USERNAME = "BountyBot";

/** Default bounty expiry in seconds (7 days) */
export const DEFAULT_EXPIRY_SECONDS = 7 * 24 * 60 * 60;

/** Moltbook polling interval in milliseconds */
export const POLL_INTERVAL_MS = 10_000;

/** Base Sepolia chain ID */
export const BASE_SEPOLIA_CHAIN_ID = 84532;

/** Base mainnet chain ID */
export const BASE_CHAIN_ID = 8453;

/** Command prefix */
export const COMMAND_PREFIX = "/";

/** Valid commands */
export const VALID_COMMANDS = [
  "claim",
  "submit",
  "approve",
  "dispute",
  "cancel",
  "wallet",
  "status",
] as const;
