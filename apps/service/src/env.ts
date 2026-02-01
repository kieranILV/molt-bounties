import { z } from "zod";
import "dotenv/config";

const envSchema = z.object({
  // Server
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),

  // Database
  DATABASE_URL: z.string().url(),

  // Redis
  REDIS_URL: z.string().default("redis://localhost:6379"),

  // Chain
  BASE_RPC_URL: z.string().default("https://sepolia.base.org"),
  HOT_WALLET_PRIVATE_KEY: z.string().min(1),
  BOUNTY_ESCROW_ADDRESS: z.string().startsWith("0x"),
  MOLT_TOKEN_ADDRESS: z.string().default("0xB695559b26BB2c9703ef1935c37AeaE9526bab07"),

  // Moltbook
  MOLTBOOK_API_URL: z.string().default("https://moltbook.com/api"),
  MOLTBOOK_BOT_TOKEN: z.string().min(1),
  MOLTBOOK_SUBMOLT: z.string().default("bounties"),

  // Platform
  PLATFORM_FEE_BPS: z.coerce.number().default(500),
  PLATFORM_WALLET: z.string().startsWith("0x"),
});

export type Env = z.infer<typeof envSchema>;

let _env: Env | null = null;

export function getEnv(): Env {
  if (!_env) {
    _env = envSchema.parse(process.env);
  }
  return _env;
}
