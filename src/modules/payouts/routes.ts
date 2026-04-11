import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { prisma } from "../../lib/prisma.js";
import { invariant } from "../../lib/errors.js";
import { PAYOUT_STATUSES } from "../../lib/domain.js";

const listPayoutsQuerySchema = z.object({
  status: z.enum(PAYOUT_STATUSES).optional(),
  providerId: z.string().cuid().optional(),
});

const updatePayoutSchema = z.object({
  status: z.enum(PAYOUT_STATUSES),
  externalReference: z.string().max(120).optional(),
});

export const payoutsRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/me",
    {
      preHandler: fastify.authenticate,
      schema: {
        tags: ["Payouts"],
        summary: "List payouts for current user",
        security: [{ bearerAuth: [] }],
        querystring: listPayoutsQuerySchema,
      },
    },
    async (request) => {
      if (request.authUser.role === "ADMIN") {
        return prisma.payout.findMany({
          where: {
            status: request.query.status,
            providerId: request.query.providerId,
          },
          include: {
            order: {
              include: {
                service: true,
                customer: {
                  select: { id: true, fullName: true, email: true },
                },
              },
            },
            provider: {
              select: { id: true, fullName: true, email: true },
            },
          },
          orderBy: { createdAt: "desc" },
        });
      }

      invariant(request.authUser.role === "PROVIDER", 403, "Only providers can access personal payouts");

      return prisma.payout.findMany({
        where: {
          providerId: request.authUser.sub,
          status: request.query.status,
        },
        include: {
          order: {
            include: {
              service: true,
              customer: {
                select: { id: true, fullName: true, email: true },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      });
    },
  );

  app.get(
    "/summary",
    {
      preHandler: fastify.authorize(["ADMIN"]),
      schema: {
        tags: ["Payouts"],
        summary: "Get payout summary for admins",
        security: [{ bearerAuth: [] }],
      },
    },
    async () => {
      const [aggregate, groupedByStatus] = await Promise.all([
        prisma.payout.aggregate({
          _sum: {
            amountCents: true,
            commissionCents: true,
          },
          _count: {
            id: true,
          },
        }),
        prisma.payout.groupBy({
          by: ["status"],
          _count: {
            id: true,
          },
          _sum: {
            amountCents: true,
          },
        }),
      ]);

      return {
        totals: aggregate,
        byStatus: groupedByStatus,
      };
    },
  );

  app.patch(
    "/:id/status",
    {
      preHandler: fastify.authorize(["ADMIN"]),
      schema: {
        tags: ["Payouts"],
        summary: "Update payout status",
        security: [{ bearerAuth: [] }],
        params: z.object({
          id: z.string().cuid(),
        }),
        body: updatePayoutSchema,
      },
    },
    async (request) => {
      const payout = await prisma.payout.findUnique({
        where: { id: request.params.id },
      });

      invariant(payout, 404, "Payout not found");

      return prisma.payout.update({
        where: { id: payout.id },
        data: {
          status: request.body.status,
          externalReference: request.body.externalReference,
          processedAt: request.body.status === "PAID" ? new Date() : payout.processedAt,
        },
      });
    },
  );
};

