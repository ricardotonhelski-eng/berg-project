import Fastify from "fastify";
import { z } from "zod";

import { env } from "./config/env";
import { handleInboundMessage } from "./modules/booking-assistant/assistant";
import { getSession } from "./modules/conversation-state/store";

async function buildApp() {
  const app = Fastify({ logger: true });

  app.get("/health", async () => ({ ok: true }));

  app.post("/messages/inbound", async (request) => {
    const body = z
      .object({
        phone: z.string().min(8),
        text: z.string().min(1)
      })
      .parse(request.body);

    return handleInboundMessage(body.phone, body.text);
  });

  app.get("/conversations/:phone", async (request) => {
    const params = z.object({ phone: z.string().min(8) }).parse(request.params);

    return {
      session: getSession(params.phone) ?? null
    };
  });

  return app;
}

buildApp()
  .then((app) =>
    app.listen({
      host: "0.0.0.0",
      port: env.BOT_PORT
    })
  )
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
