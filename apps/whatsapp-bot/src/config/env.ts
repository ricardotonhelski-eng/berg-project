import "dotenv/config";

import { z } from "zod";

const envSchema = z
  .object({
    BOT_PORT: z.coerce.number().default(3334),
    API_BASE_URL: z.string().url().default("http://127.0.0.1:3333"),
    BOT_SHARED_SECRET: z.string().min(16).default("change-me-bot-shared-secret"),
    NOTIFICATION_POLL_INTERVAL_MS: z.coerce.number().int().min(1000).default(5000),
    WHATSAPP_PROVIDER: z.enum(["console", "meta"]).default("console"),
    WHATSAPP_VERIFY_TOKEN: z.string().optional(),
    WHATSAPP_APP_SECRET: z.string().optional(),
    WHATSAPP_ACCESS_TOKEN: z.string().optional(),
    WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
    WHATSAPP_GRAPH_VERSION: z.string().default("v23.0")
  })
  .superRefine((value, ctx) => {
    if (value.WHATSAPP_PROVIDER !== "meta") {
      return;
    }

    for (const [key, currentValue] of Object.entries({
      WHATSAPP_VERIFY_TOKEN: value.WHATSAPP_VERIFY_TOKEN,
      WHATSAPP_APP_SECRET: value.WHATSAPP_APP_SECRET,
      WHATSAPP_ACCESS_TOKEN: value.WHATSAPP_ACCESS_TOKEN,
      WHATSAPP_PHONE_NUMBER_ID: value.WHATSAPP_PHONE_NUMBER_ID
    })) {
      if (!currentValue) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: `${key} is required when WHATSAPP_PROVIDER=meta`
        });
      }
    }
  });

export const env = envSchema.parse(process.env);
