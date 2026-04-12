import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

import { env } from "../config/env";
import { PrismaClient } from "../generated/prisma/client";

const pool = new pg.Pool({
  connectionString: env.DATABASE_URL
});

const adapter = new PrismaPg(pool);

export const prisma: InstanceType<typeof PrismaClient> = new PrismaClient({ adapter });
export { pool };
