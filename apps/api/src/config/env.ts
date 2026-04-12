import "dotenv/config";

import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32).default("change-me-with-at-least-32-characters"),
  API_PORT: z.coerce.number().default(3333),
  BOT_SHARED_SECRET: z.string().min(16).default("change-me-bot-shared-secret"),
  OFFER_EXPIRATION_MINUTES: z.coerce.number().int().positive().default(10)
});

export const env = envSchema.parse(process.env);
