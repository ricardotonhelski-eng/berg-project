import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";

import { env } from "../../config/env";
import { assertInternalBotRequest } from "../../lib/internal-auth";
import { sqlite } from "../../lib/sqlite";
import { processExpiredOffers } from "../../shared/booking";

const botSessionParamsSchema = z.object({
  phone: z.string().min(8)
});

const availableProfessionalSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  salonName: z.string(),
  locationAddress: z.string(),
  fixedPriceCents: z.number().int(),
  durationMinutes: z.number().int()
});

const botSessionSchema = z.object({
  step: z.enum(["ASK_NAME", "ASK_SERVICE", "ASK_START", "ASK_PROFESSIONAL", "ASK_CONFIRMATION", "DONE"]),
  customerName: z.string().optional(),
  serviceCode: z.string().optional(),
  serviceName: z.string().optional(),
  startAtIso: z.string().optional(),
  availableProfessionals: z.array(availableProfessionalSchema).optional(),
  selectedProfessionalId: z.string().optional(),
  requestMode: z.enum(["SELECTED_PROFESSIONAL", "FIRST_AVAILABLE"]).optional(),
  bookingRequestId: z.string().optional()
});

function parseStoredSession(session: {
  phone: string;
  step: "ASK_NAME" | "ASK_SERVICE" | "ASK_START" | "ASK_PROFESSIONAL" | "ASK_CONFIRMATION" | "DONE";
  customerName: string | null;
  serviceCode: string | null;
  serviceName: string | null;
  startAtIso: string | null;
  availableProfessionalsJson: string | null;
  selectedProfessionalId: string | null;
  requestMode: "SELECTED_PROFESSIONAL" | "FIRST_AVAILABLE" | null;
  bookingRequestId: string | null;
}) {
  return {
    phone: session.phone,
    step: session.step,
    customerName: session.customerName ?? undefined,
    serviceCode: session.serviceCode ?? undefined,
    serviceName: session.serviceName ?? undefined,
    startAtIso: session.startAtIso ?? undefined,
    availableProfessionals: session.availableProfessionalsJson
      ? (JSON.parse(session.availableProfessionalsJson) as z.infer<typeof availableProfessionalSchema>[])
      : undefined,
    selectedProfessionalId: session.selectedProfessionalId ?? undefined,
    requestMode: session.requestMode ?? undefined,
    bookingRequestId: session.bookingRequestId ?? undefined
  };
}

function getNotificationBackoffMs(attemptNumber: number) {
  const exponent = Math.max(0, attemptNumber - 1);
  const backoff = env.NOTIFICATION_BASE_BACKOFF_MS * 2 ** exponent;
  return Math.min(backoff, 15 * 60 * 1000);
}

export const internalRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", assertInternalBotRequest);

  app.get("/bot/sessions/:phone", async (request) => {
    const params = botSessionParamsSchema.parse(request.params);

    const session = sqlite
      .prepare(
        `SELECT phone, step, customerName, serviceCode, serviceName, startAtIso, availableProfessionalsJson, selectedProfessionalId, requestMode, bookingRequestId
         FROM BotSession
         WHERE phone = ?`
      )
      .get(params.phone) as
      | {
          phone: string;
          step: "ASK_NAME" | "ASK_SERVICE" | "ASK_START" | "ASK_PROFESSIONAL" | "ASK_CONFIRMATION" | "DONE";
          customerName: string | null;
          serviceCode: string | null;
          serviceName: string | null;
          startAtIso: string | null;
          availableProfessionalsJson: string | null;
          selectedProfessionalId: string | null;
          requestMode: "SELECTED_PROFESSIONAL" | "FIRST_AVAILABLE" | null;
          bookingRequestId: string | null;
        }
      | undefined;

    return {
      session: session ? parseStoredSession(session) : null
    };
  });

  app.put("/bot/sessions/:phone", async (request) => {
    const params = botSessionParamsSchema.parse(request.params);
    const body = botSessionSchema.parse(request.body);

    const availableProfessionalsJson = body.availableProfessionals ? JSON.stringify(body.availableProfessionals) : null;

    sqlite.prepare(
      `INSERT INTO BotSession (
        phone, step, customerName, serviceCode, serviceName, startAtIso, availableProfessionalsJson, selectedProfessionalId, requestMode, bookingRequestId, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      ON CONFLICT(phone) DO UPDATE SET
        step = excluded.step,
        customerName = excluded.customerName,
        serviceCode = excluded.serviceCode,
        serviceName = excluded.serviceName,
        startAtIso = excluded.startAtIso,
        availableProfessionalsJson = excluded.availableProfessionalsJson,
        selectedProfessionalId = excluded.selectedProfessionalId,
        requestMode = excluded.requestMode,
        bookingRequestId = excluded.bookingRequestId,
        updatedAt = CURRENT_TIMESTAMP`
    ).run(
      params.phone,
      body.step,
      body.customerName ?? null,
      body.serviceCode ?? null,
      body.serviceName ?? null,
      body.startAtIso ?? null,
      availableProfessionalsJson,
      body.selectedProfessionalId ?? null,
      body.requestMode ?? null,
      body.bookingRequestId ?? null
    );

    const session = sqlite
      .prepare(
        `SELECT phone, step, customerName, serviceCode, serviceName, startAtIso, availableProfessionalsJson, selectedProfessionalId, requestMode, bookingRequestId
         FROM BotSession
         WHERE phone = ?`
      )
      .get(params.phone) as {
      phone: string;
      step: "ASK_NAME" | "ASK_SERVICE" | "ASK_START" | "ASK_PROFESSIONAL" | "ASK_CONFIRMATION" | "DONE";
      customerName: string | null;
      serviceCode: string | null;
      serviceName: string | null;
      startAtIso: string | null;
      availableProfessionalsJson: string | null;
      selectedProfessionalId: string | null;
      requestMode: "SELECTED_PROFESSIONAL" | "FIRST_AVAILABLE" | null;
      bookingRequestId: string | null;
    };

    return {
      session: parseStoredSession(session)
    };
  });

  app.delete("/bot/sessions/:phone", async (request, reply) => {
    const params = botSessionParamsSchema.parse(request.params);

    sqlite.prepare("DELETE FROM BotSession WHERE phone = ?").run(params.phone);

    return reply.status(204).send();
  });

  app.post("/dispatch/process-expired", async () => processExpiredOffers());

  app.get("/notifications/pending", async (request) => {
    const query = z
      .object({
        limit: z.coerce.number().int().min(1).max(100).default(20)
      })
      .parse(request.query);

    return sqlite
      .prepare(
        `SELECT id, whatsappNumber, bookingRequestId, appointmentId, kind, status, body, attempts, nextAttemptAt
         FROM Notification
         WHERE status = 'PENDING'
           AND datetime(nextAttemptAt) <= datetime('now')
         ORDER BY datetime(nextAttemptAt) ASC, datetime(createdAt) ASC
         LIMIT ?`
      )
      .all(query.limit);
  });

  app.get("/notifications/summary", async () => {
    const counts = sqlite
      .prepare(
        `SELECT status, COUNT(*) as count
         FROM Notification
         GROUP BY status`
      )
      .all() as Array<{
      status: "PENDING" | "SENT" | "FAILED";
      count: number;
    }>;

    const summary = {
      pending: 0,
      sent: 0,
      failed: 0
    };

    for (const row of counts) {
      if (row.status === "PENDING") {
        summary.pending = row.count;
      }

      if (row.status === "SENT") {
        summary.sent = row.count;
      }

      if (row.status === "FAILED") {
        summary.failed = row.count;
      }
    }

    const duePendingRow = sqlite
      .prepare(
        `SELECT COUNT(*) as count
         FROM Notification
         WHERE status = 'PENDING'
           AND datetime(nextAttemptAt) <= datetime('now')`
      )
      .get() as { count: number };

    const failedLast24HoursRow = sqlite
      .prepare(
        `SELECT COUNT(*) as count
         FROM Notification
         WHERE status = 'FAILED'
           AND datetime(updatedAt) >= datetime('now', '-1 day')`
      )
      .get() as { count: number };

    return {
      ...summary,
      duePending: duePendingRow.count,
      failedLast24Hours: failedLast24HoursRow.count
    };
  });

  app.post("/notifications/:id/sent", async (request) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    const body = z
      .object({
        providerMessageId: z.string().min(1).max(255).optional(),
        httpStatus: z.number().int().min(100).max(599).optional()
      })
      .parse(request.body ?? {});

    sqlite
      .prepare(
        `UPDATE Notification
         SET status = 'SENT',
             sentAt = CURRENT_TIMESTAMP,
             lastAttemptAt = CURRENT_TIMESTAMP,
             lastHttpStatus = ?,
             providerMessageId = ?,
             attempts = attempts + 1,
             errorMessage = NULL,
             updatedAt = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .run(body.httpStatus ?? null, body.providerMessageId ?? null, params.id);

    return {
      ok: true
    };
  });

  app.post("/notifications/:id/failed", async (request) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    const body = z
      .object({
        errorMessage: z.string().min(1).max(1000),
        httpStatus: z.number().int().min(100).max(599).optional()
      })
      .parse(request.body);

    const existing = sqlite
      .prepare(
        `SELECT attempts
         FROM Notification
         WHERE id = ?`
      )
      .get(params.id) as { attempts: number } | undefined;

    if (!existing) {
      return {
        ok: false
      };
    }

    const nextAttemptNumber = existing.attempts + 1;
    const shouldFailPermanently = nextAttemptNumber >= env.NOTIFICATION_MAX_ATTEMPTS;
    const nextAttemptAt = new Date(Date.now() + getNotificationBackoffMs(nextAttemptNumber)).toISOString();

    sqlite
      .prepare(
        `UPDATE Notification
         SET status = ?,
             errorMessage = ?,
             lastAttemptAt = CURRENT_TIMESTAMP,
             lastHttpStatus = ?,
             attempts = ?,
             nextAttemptAt = ?,
             updatedAt = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .run(
        shouldFailPermanently ? "FAILED" : "PENDING",
        body.errorMessage,
        body.httpStatus ?? null,
        nextAttemptNumber,
        nextAttemptAt,
        params.id
      );

    return {
      ok: true,
      status: shouldFailPermanently ? "FAILED" : "PENDING",
      attempts: nextAttemptNumber,
      nextAttemptAt: shouldFailPermanently ? null : nextAttemptAt
    };
  });
};
