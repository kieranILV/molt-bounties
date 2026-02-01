import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

let _db: ReturnType<typeof createDb> | null = null;

function createDb(url: string) {
  const client = postgres(url);
  return drizzle(client, { schema });
}

export function getDb(url: string) {
  if (!_db) {
    _db = createDb(url);
  }
  return _db;
}

export type Database = ReturnType<typeof getDb>;

export { schema };
