import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";

import { env } from "../../config/env";
import { assertInternalBotRequest } from "../../lib/internal-auth";
import { prisma } from "../../lib/prisma";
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

    const session = await prisma.botSession.findUnique({
      where: {
        phone: params.phone
      }
    });

    return {
      session: session ? parseStoredSession(session) : null
    };
  });

  app.put("/bot/sessions/:phone", async (request) => {
    const params = botSessionParamsSchema.parse(request.params);
    const body = botSessionSchema.parse(request.body);

    const session = await prisma.botSession.upsert({
      where: {
        phone: params.phone
      },
      update: {
        step: body.step,
        customerName: body.customerName ?? null,
        serviceCode: body.serviceCode ?? null,
        serviceName: body.serviceName ?? null,
        startAtIso: body.startAtIso ?? null,
        availableProfessionalsJson: body.availableProfessionals ? JSON.stringify(body.availableProfessionals) : null,
        selectedProfessionalId: body.selectedProfessionalId ?? null,
        requestMode: body.requestMode ?? null,
        bookingRequestId: body.bookingRequestId ?? null
      },
      create: {
        phone: params.phone,
        step: body.step,
        customerName: body.customerName ?? null,
        serviceCode: body.serviceCode ?? null,
        serviceName: body.serviceName ?? null,
        startAtIso: body.startAtIso ?? null,
        availableProfessionalsJson: body.availableProfessionals ? JSON.stringify(body.availableProfessionals) : null,
        selectedProfessionalId: body.selectedProfessionalId ?? null,
        requestMode: body.requestMode ?? null,
        bookingRequestId: body.bookingRequestId ?? null
      }
    });

    return {
      session: parseStoredSession(session)
    };
  });

  app.delete("/bot/sessions/:phone", async (request, reply) => {
    const params = botSessionParamsSchema.parse(request.params);

    await prisma.botSession.deleteMany({
      where: {
        phone: params.phone
      }
    });

    return reply.status(204).send();
  });

  app.post("/dispatch/process-expired", async () => processExpiredOffers());

  app.get("/notifications/pending", async (request) => {
    const query = z
      .object({
        limit: z.coerce.number().int().min(1).max(100).default(20)
      })
      .parse(request.query);

    return prisma.notification.findMany({
      where: {
        status: "PENDING",
        nextAttemptAt: {
          lte: new Date()
        }
      },
      select: {
        id: true,
        whatsappNumber: true,
        bookingRequestId: true,
        appointmentId: true,
        kind: true,
        status: true,
        body: true,
        attempts: true,
        nextAttemptAt: true
      },
      orderBy: [{ nextAttemptAt: "asc" }, { createdAt: "asc" }],
      take: query.limit
    });
  });

  app.get("/notifications/summary", async () => {
    const now = new Date();
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const pending = await prisma.notification.count({
      where: {
        status: "PENDING"
      }
    });

    const sent = await prisma.notification.count({
      where: {
        status: "SENT"
      }
    });

    const failed = await prisma.notification.count({
      where: {
        status: "FAILED"
      }
    });

    const duePending = await prisma.notification.count({
      where: {
        status: "PENDING",
        nextAttemptAt: {
          lte: now
        }
      }
    });

    const failedLast24Hours = await prisma.notification.count({
      where: {
        status: "FAILED",
        updatedAt: {
          gte: last24Hours
        }
      }
    });

    return {
      pending,
      sent,
      failed,
      duePending,
      failedLast24Hours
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

    await prisma.notification.update({
      where: {
        id: params.id
      },
      data: {
        status: "SENT",
        sentAt: new Date(),
        lastAttemptAt: new Date(),
        lastHttpStatus: body.httpStatus ?? null,
        providerMessageId: body.providerMessageId ?? null,
        attempts: {
          increment: 1
        },
        errorMessage: null
      }
    });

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

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.notification.findUnique({
        where: {
          id: params.id
        },
        select: {
          attempts: true
        }
      });

      if (!existing) {
        return null;
      }

      const nextAttemptNumber = existing.attempts + 1;
      const shouldFailPermanently = nextAttemptNumber >= env.NOTIFICATION_MAX_ATTEMPTS;
      const nextAttemptAt = new Date(Date.now() + getNotificationBackoffMs(nextAttemptNumber));

      await tx.notification.update({
        where: {
          id: params.id
        },
        data: {
          status: shouldFailPermanently ? "FAILED" : "PENDING",
          errorMessage: body.errorMessage,
          lastAttemptAt: new Date(),
          lastHttpStatus: body.httpStatus ?? null,
          attempts: nextAttemptNumber,
          nextAttemptAt: shouldFailPermanently ? new Date() : nextAttemptAt
        }
      });

      return {
        status: shouldFailPermanently ? "FAILED" : "PENDING",
        attempts: nextAttemptNumber,
        nextAttemptAt: shouldFailPermanently ? null : nextAttemptAt.toISOString()
      };
    });

    if (!result) {
      return {
        ok: false
      };
    }

    return {
      ok: true,
      ...result
    };
  });
};
