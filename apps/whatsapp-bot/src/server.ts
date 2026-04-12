import crypto from "node:crypto";

import fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import fastifyRawBody from "fastify-raw-body";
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

function safeCompare(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);

  if (left.length !== right.length) {
    return false;
  }

  return crypto.timingSafeEqual(left, right);
}

function toBuffer(rawBody: Buffer | string | undefined) {
  if (typeof rawBody === "string") {
    return Buffer.from(rawBody);
  }

  return rawBody;
}

function verifyMetaSignature(rawBody: Buffer | string | undefined, signatureHeader: string | undefined) {
  if (!env.WHATSAPP_APP_SECRET) {
    return true;
  }

  const payload = toBuffer(rawBody);

  if (!payload || !signatureHeader) {
    return false;
  }

  const expected = `sha256=${crypto.createHmac("sha256", env.WHATSAPP_APP_SECRET).update(payload).digest("hex")}`;
  return safeCompare(expected, signatureHeader);
}

function extractHttpStatus(error: unknown) {
  if (error && typeof error === "object" && "httpStatus" in error && typeof error.httpStatus === "number") {
    return error.httpStatus;
  }

  return undefined;
}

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
  const app = fastify({
    logger: true,
    genReqId: () => crypto.randomUUID()
  });
  const provider = createWhatsappProvider();
  let polling = false;

  await app.register(fastifyRawBody, {
    field: "rawBody",
    global: false,
    encoding: false,
    runFirst: true
  });

  async function flushOperationalQueue() {
    if (polling) {
      return;
    }

    polling = true;

    try {
      const notifications = await getPendingNotifications(30);

      for (const notification of notifications) {
        try {
          const result = await provider.sendTextMessage(notification.whatsappNumber, notification.body);
          await markNotificationSent(notification.id, result);
          app.log.info(
            {
              notificationId: notification.id,
              whatsappNumber: notification.whatsappNumber,
              kind: notification.kind,
              attempt: notification.attempts + 1,
              provider: provider.kind,
              providerMessageId: result.providerMessageId,
              httpStatus: result.httpStatus
            },
            "Notification delivered"
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : "Notification delivery failed";
          const httpStatus = extractHttpStatus(error);
          await markNotificationFailed(notification.id, {
            errorMessage: message,
            httpStatus
          });
          app.log.error(
            {
              notificationId: notification.id,
              whatsappNumber: notification.whatsappNumber,
              kind: notification.kind,
              attempt: notification.attempts + 1,
              provider: provider.kind,
              httpStatus,
              error: message
            },
            "Failed to deliver notification"
          );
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
    provider: provider.kind,
    timestamp: new Date().toISOString()
  }));

  app.setErrorHandler((error: Error, request: FastifyRequest, reply: FastifyReply) => {
    const errorId = crypto.randomUUID();
    app.log.error(
      {
        errorId,
        requestId: request.id,
        method: request.method,
        url: request.url,
        error
      },
      "Unhandled bot error"
    );

    return reply.status(500).send({
      message: "Internal server error",
      errorId,
      requestId: request.id
    });
  });

  app.get("/outbound/log", async () => ({
    messages: getConsoleOutboundLog()
  }));

  app.post("/messages/inbound", async (request: FastifyRequest) => {
    const body = z
      .object({
        phone: z.string().min(8),
        text: z.string().min(1)
      })
      .parse(request.body);

    const result = await handleInboundMessage(body.phone, body.text);
    app.log.info({ phone: body.phone, source: "manual-inbound" }, "Inbound message processed");
    return result;
  });

  app.get("/conversations/:phone", async (request: FastifyRequest) => {
    const params = z.object({ phone: z.string().min(8) }).parse(request.params);

    return {
      session: await getSession(params.phone)
    };
  });

  app.get("/webhooks/meta/whatsapp", async (request: FastifyRequest, reply: FastifyReply) => {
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

  app.post(
    "/webhooks/meta/whatsapp",
    { config: { rawBody: true } },
    async (request: FastifyRequest, reply: FastifyReply) => {
    const signatureHeader = request.headers["x-hub-signature-256"];

    if (!verifyMetaSignature(request.rawBody, typeof signatureHeader === "string" ? signatureHeader : undefined)) {
      app.log.warn(
        {
          hasRawBody: Boolean(request.rawBody),
          hasSignatureHeader: typeof signatureHeader === "string"
        },
        "Rejected Meta webhook due to invalid signature"
      );
      return reply.status(401).send({ message: "Invalid signature" });
    }

    const inboundMessages = extractMetaTextMessages(request.body);

    for (const message of inboundMessages) {
      const result = await handleInboundMessage(message.phone, message.text);
      const response = await provider.sendTextMessage(message.phone, result.reply);
      app.log.info(
        {
          phone: message.phone,
          source: "meta-webhook",
          provider: provider.kind,
          providerMessageId: response.providerMessageId
        },
        "Inbound WhatsApp message processed"
      );
    }

      return reply.status(200).send({ received: true });
    }
  );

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
