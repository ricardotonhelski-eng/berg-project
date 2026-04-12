import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";

import { AppError, invariant } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { getEligibleProfessionals, toRequestedEndAt } from "../../shared/scheduling";

const availabilitySlotSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  startMinutes: z.number().int().min(0).max(1439),
  endMinutes: z.number().int().min(1).max(1440),
  active: z.boolean().default(true)
});

const replaceAvailabilitySchema = z.object({
  slots: z.array(availabilitySlotSchema)
});

const availableProfessionalsQuerySchema = z.object({
  serviceCode: z.string().min(1),
  startAt: z.coerce.date()
});

export const availabilityRoutes: FastifyPluginAsync = async (app) => {
  app.get("/me/availability", { preHandler: app.authenticate }, async (request) =>
    prisma.availabilityRule.findMany({
      where: {
        professionalId: request.userContext!.professionalId
      },
      orderBy: [{ weekday: "asc" }, { startMinutes: "asc" }]
    })
  );

  app.put("/me/availability", { preHandler: app.authenticate }, async (request) => {
    const body = replaceAvailabilitySchema.parse(request.body);
    const professionalId = request.userContext!.professionalId;

    body.slots.forEach((slot) => {
      invariant(slot.endMinutes > slot.startMinutes, 400, "Availability slot end must be after start");
    });

    return prisma.$transaction(async (tx) => {
      await tx.availabilityRule.deleteMany({
        where: {
          professionalId
        }
      });

      if (body.slots.length > 0) {
        await tx.availabilityRule.createMany({
          data: body.slots.map((slot) => ({
            professionalId,
            weekday: slot.weekday,
            startMinutes: slot.startMinutes,
            endMinutes: slot.endMinutes,
            active: slot.active
          }))
        });
      }

      return tx.availabilityRule.findMany({
        where: {
          professionalId
        },
        orderBy: [{ weekday: "asc" }, { startMinutes: "asc" }]
      });
    });
  });

  app.get("/public/professionals/available", async (request) => {
    const query = availableProfessionalsQuerySchema.parse(request.query);
    const service = await prisma.serviceDefinition.findUnique({
      where: {
        code: query.serviceCode
      }
    });

    if (!service?.active) {
      throw new AppError(404, "Service not found");
    }

    const endAt = toRequestedEndAt(query.startAt, service.durationMinutes);
    const professionals = await getEligibleProfessionals(query.serviceCode, query.startAt, endAt);

    return professionals.map((professional) => ({
      ...professional,
      serviceCode: query.serviceCode,
      fixedPriceCents: service.fixedPriceCents,
      durationMinutes: service.durationMinutes
    }));
  });
};
