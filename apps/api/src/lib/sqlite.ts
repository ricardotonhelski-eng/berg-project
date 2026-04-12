import Database from "better-sqlite3";
import path from "node:path";

import { env } from "../config/env";

function resolveDatabasePath(databaseUrl: string) {
  if (!databaseUrl.startsWith("file:")) {
    throw new Error("Only SQLite file URLs are supported by the local sqlite helper.");
  }

  return path.resolve(process.cwd(), databaseUrl.slice("file:".length));
}

export const sqlite = new Database(resolveDatabasePath(env.DATABASE_URL));
