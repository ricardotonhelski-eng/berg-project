import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";

import { env } from "../config/env.js";

export const pgPool = new Pool({
  connectionString: env.DATABASE_URL,
});

const adapter = new PrismaPg(pgPool, {
  disposeExternalPool: false,
});

export const prisma = new PrismaClient({
  adapter,
  log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
});
