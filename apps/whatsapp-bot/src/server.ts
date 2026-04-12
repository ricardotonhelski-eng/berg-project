import Fastify from "fastify";
import { z } from "zod";

import {
  getPendingNotifications,
  markNotificationFailed,
  markNotificationSent
} from "./adapters/api-client";
import { env } from "./config/env";
import { handleInboundMessage } from "./modules/booking-assistant/assistant";
import { getSession } from "./modules/conversation-state/store";
import { getConsoleOutboundLog } from "./providers/console-provider";
import { createWhatsappProvider } from "./providers";

function extractMetaTextMessages(payload: unknown) {
  const messages: Array<{ phone: string; text: string }> = [];

  if (!payload || typeof payload !== "object" || !("entry" in payload) || !Array.isArray(payload.entry)) {
    return messages;
  }

  for (const entry of payload.entry) {
    if (!entry || typeof entry !== "object" || !("changes" in entry) || !Array.isArray(entry.changes)) {
      continue;
    }

    for (const change of entry.changes) {
      const value = change && typeof change === "object" && "value" in change ? change.value : null;

      if (!value || typeof value !== "object" || !("messages" in value) || !Array.isArray(value.messages)) {
        continue;
      }

      for (const message of value.messages) {
        if (
          message &&
          typeof message === "object" &&
          "from" in message &&
          typeof message.from === "string" &&
          "text" in message &&
          message.text &&
          typeof message.text === "object" &&
          "body" in message.text &&
          typeof message.text.body === "string"
        ) {
          messages.push({
            phone: message.from,
            text: message.text.body
          });
        }
      }
    }
  }

  return messages;
}

async function buildApp() {
  const app = Fastify({ logger: true });
  const provider = createWhatsappProvider();
  let polling = false;

  async function flushOperationalQueue() {
    if (polling) {
      return;
    }

    polling = true;

    try {
      const notifications = await getPendingNotifications(30);

      for (const notification of notifications) {
        try {
          await provider.sendTextMessage(notification.whatsappNumber, notification.body);
          await markNotificationSent(notification.id);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Notification delivery failed";
          await markNotificationFailed(notification.id, message);
          app.log.error({ notificationId: notification.id, error: message }, "Failed to deliver notification");
        }
      }
    } catch (error) {
      app.log.error({ error }, "Failed to process operational queue");
    } finally {
      polling = false;
    }
  }

  app.get("/health", async () => ({
    ok: true,
    provider: provider.kind
  }));

  app.get("/outbound/log", async () => ({
    messages: getConsoleOutboundLog()
  }));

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
      session: await getSession(params.phone)
    };
  });

  app.get("/webhooks/meta/whatsapp", async (request, reply) => {
    const query = z
      .object({
        "hub.mode": z.string().optional(),
        "hub.verify_token": z.string().optional(),
        "hub.challenge": z.string().optional()
      })
      .parse(request.query);

    if (query["hub.mode"] === "subscribe" && query["hub.verify_token"] === env.WHATSAPP_VERIFY_TOKEN) {
      return reply.status(200).send(query["hub.challenge"] ?? "");
    }

    return reply.status(403).send("Forbidden");
  });

  app.post("/webhooks/meta/whatsapp", async (request, reply) => {
    const inboundMessages = extractMetaTextMessages(request.body);

    for (const message of inboundMessages) {
      const result = await handleInboundMessage(message.phone, message.text);
      await provider.sendTextMessage(message.phone, result.reply);
    }

    return reply.status(200).send({ received: true });
  });

  app.post("/internal/notifications/process", async () => {
    await flushOperationalQueue();

    return {
      ok: true
    };
  });

  setInterval(() => {
    void flushOperationalQueue();
  }, env.NOTIFICATION_POLL_INTERVAL_MS).unref();

  void flushOperationalQueue();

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
