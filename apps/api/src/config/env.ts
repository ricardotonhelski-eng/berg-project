import "dotenv/config";

import { z } from "zod";

const rawEnv = z
  .object({
    DATABASE_URL: z.string().min(1),
    JWT_SECRET: z.string().min(32).default("change-me-with-at-least-32-characters"),
    PORT: z.coerce.number().optional(),
    API_PORT: z.coerce.number().optional(),
    BOT_SHARED_SECRET: z.string().min(16).default("change-me-bot-shared-secret"),
    OFFER_EXPIRATION_MINUTES: z.coerce.number().int().positive().default(10),
    NOTIFICATION_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(5),
    NOTIFICATION_BASE_BACKOFF_MS: z.coerce.number().int().min(1000).default(15000),
    CORS_ORIGIN: z.string().optional()
  })
  .parse(process.env);

export const env = {
  ...rawEnv,
  API_PORT: rawEnv.PORT ?? rawEnv.API_PORT ?? 3333
};
