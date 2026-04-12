import "dotenv/config";

import { z } from "zod";

const envSchema = z.object({
  BOT_PORT: z.coerce.number().default(3334),
  API_BASE_URL: z.string().url().default("http://127.0.0.1:3333")
});

export const env = envSchema.parse(process.env);
