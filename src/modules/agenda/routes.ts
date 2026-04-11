import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { prisma } from "../../lib/prisma.js";
import { invariant } from "../../lib/errors.js";

const availabilitySlotSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startMinutes: z.number().int().min(0).max(1_439),
  endMinutes: z.number().int().min(1).max(1_440),
  timezone: z.string().min(3).default("America/Sao_Paulo"),
  active: z.boolean().default(true),
});

const setAvailabilitySchema = z.object({
  providerId: z.string().cuid().optional(),
  slots: z.array(availabilitySlotSchema).min(1),
});

const agendaRangeSchema = z.object({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  providerId: z.string().cuid().optional(),
});

export const agendaRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/providers/:providerId/availability",
    {
      schema: {
        tags: ["Agenda"],
        summary: "Get provider recurring availability",
        params: z.object({
          providerId: z.string().cuid(),
        }),
      },
    },
    async (request) => {
      const profile = await prisma.providerProfile.findUnique({
        where: { userId: request.params.providerId },
        include: {
          availability: {
            orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
          },
        },
      });

      invariant(profile, 404, "Provider profile not found");

      return profile.availability;
    },
  );

  app.put(
    "/availability",
    {
      preHandler: fastify.authorize(["PROVIDER", "ADMIN"]),
      schema: {
        tags: ["Agenda"],
        summary: "Replace provider recurring availability",
        security: [{ bearerAuth: [] }],
        body: setAvailabilitySchema,
      },
    },
    async (request) => {
      const providerId = request.authUser.role === "ADMIN" ? request.body.providerId : request.authUser.sub;

      invariant(providerId, 400, "Provider is required");

      const profile = await prisma.providerProfile.findUnique({
        where: { userId: providerId },
      });

      invariant(profile, 404, "Provider profile not found");

      return prisma.$transaction(async (tx) => {
        await tx.availabilitySlot.deleteMany({
          where: { providerProfileId: profile.id },
        });

        await tx.availabilitySlot.createMany({
          data: request.body.slots.map((slot) => ({
            providerProfileId: profile.id,
            dayOfWeek: slot.dayOfWeek,
            startMinutes: slot.startMinutes,
            endMinutes: slot.endMinutes,
            timezone: slot.timezone,
            active: slot.active,
          })),
        });

        return tx.availabilitySlot.findMany({
          where: { providerProfileId: profile.id },
          orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
        });
      });
    },
  );

  app.get(
    "/me",
    {
      preHandler: fastify.authenticate,
      schema: {
        tags: ["Agenda"],
        summary: "Get agenda for current user",
        security: [{ bearerAuth: [] }],
        querystring: agendaRangeSchema,
      },
    },
    async (request) => {
      const from = request.query.from ? new Date(request.query.from) : new Date();
      const to = request.query.to ? new Date(request.query.to) : new Date(Date.now() + 30 * 86_400_000);

      if (request.authUser.role === "ADMIN") {
        return prisma.order.findMany({
          where: {
            providerId: request.query.providerId,
            scheduledStart: { gte: from, lte: to },
          },
          include: {
            service: true,
            customer: {
              select: { id: true, fullName: true, email: true },
            },
            provider: {
              select: { id: true, fullName: true, email: true },
            },
          },
          orderBy: { scheduledStart: "asc" },
        });
      }

      if (request.authUser.role === "PROVIDER") {
        const [availability, orders] = await Promise.all([
          prisma.availabilitySlot.findMany({
            where: {
              providerProfile: {
                userId: request.authUser.sub,
              },
            },
            orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
          }),
          prisma.order.findMany({
            where: {
              providerId: request.authUser.sub,
              scheduledStart: { gte: from, lte: to },
            },
            include: {
              service: true,
              customer: {
                select: { id: true, fullName: true, email: true },
              },
            },
            orderBy: { scheduledStart: "asc" },
          }),
        ]);

        return { availability, orders };
      }

      return prisma.order.findMany({
        where: {
          customerId: request.authUser.sub,
          scheduledStart: { gte: from, lte: to },
        },
        include: {
          service: true,
          provider: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
        },
        orderBy: { scheduledStart: "asc" },
      });
    },
  );
};
