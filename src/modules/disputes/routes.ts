import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { prisma } from "../../lib/prisma.js";
import { invariant } from "../../lib/errors.js";
import { DISPUTE_STATUSES, type DisputeResolution } from "../../lib/domain.js";
import { getOrderOrThrow, assertOrderParticipant, orderDetailInclude } from "../orders/service.js";

const createDisputeSchema = z.object({
  orderId: z.string().cuid(),
  reason: z.string().min(10).max(2_000),
});

const updateDisputeStatusSchema = z.object({
  status: z.enum(DISPUTE_STATUSES),
  note: z.string().max(2_000).optional(),
});

const resolveDisputeSchema = z.object({
  resolutionType: z.enum(["RELEASE_PAYOUT", "REFUND_CUSTOMER"]),
  resolutionNote: z.string().max(2_000).optional(),
});

export const disputesRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/me",
    {
      preHandler: fastify.authenticate,
      schema: {
        tags: ["Disputes"],
        summary: "List disputes for current user",
        security: [{ bearerAuth: [] }],
      },
    },
    async (request) => {
      if (request.authUser.role === "ADMIN") {
        return prisma.dispute.findMany({
          include: {
            order: {
              include: orderDetailInclude,
            },
            openedBy: {
              select: { id: true, fullName: true, email: true, role: true },
            },
            resolvedBy: {
              select: { id: true, fullName: true, email: true, role: true },
            },
          },
          orderBy: { createdAt: "desc" },
        });
      }

      return prisma.dispute.findMany({
        where: {
          OR: [
            { openedById: request.authUser.sub },
            { order: { customerId: request.authUser.sub } },
            { order: { providerId: request.authUser.sub } },
          ],
        },
        include: {
          order: {
            include: orderDetailInclude,
          },
          openedBy: {
            select: { id: true, fullName: true, email: true, role: true },
          },
          resolvedBy: {
            select: { id: true, fullName: true, email: true, role: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });
    },
  );

  app.post(
    "/",
    {
      preHandler: fastify.authorize(["CUSTOMER", "PROVIDER", "ADMIN"]),
      schema: {
        tags: ["Disputes"],
        summary: "Open a dispute for an order",
        security: [{ bearerAuth: [] }],
        body: createDisputeSchema,
      },
    },
    async (request, reply) => {
      const order = await getOrderOrThrow(request.body.orderId);
      assertOrderParticipant(order, request.authUser);

      invariant(["ACCEPTED", "IN_PROGRESS", "COMPLETED"].includes(order.status), 400, "Order cannot be disputed");
      invariant(!order.dispute, 409, "Dispute already exists for this order");

      const dispute = await prisma.$transaction(async (tx) => {
        const createdDispute = await tx.dispute.create({
          data: {
            orderId: order.id,
            openedById: request.authUser.sub,
            reason: request.body.reason,
            status: "OPEN",
          },
        });

        await tx.order.update({
          where: { id: order.id },
          data: {
            status: "DISPUTED",
          },
        });

        await tx.payout.updateMany({
          where: { orderId: order.id },
          data: {
            status: "HOLD",
          },
        });

        await tx.chatMessage.create({
          data: {
            orderId: order.id,
            senderId: order.providerId,
            kind: "SYSTEM",
            content: "Uma disputa foi aberta para este pedido.",
          },
        });

        return createdDispute;
      });

      return reply.status(201).send(dispute);
    },
  );

  app.patch(
    "/:id/status",
    {
      preHandler: fastify.authorize(["ADMIN"]),
      schema: {
        tags: ["Disputes"],
        summary: "Update dispute review status",
        security: [{ bearerAuth: [] }],
        params: z.object({
          id: z.string().cuid(),
        }),
        body: updateDisputeStatusSchema,
      },
    },
    async (request) => {
      invariant(request.body.status !== "RESOLVED", 400, "Use the resolve endpoint to resolve disputes");

      const dispute = await prisma.dispute.findUnique({
        where: { id: request.params.id },
        include: {
          order: true,
        },
      });

      invariant(dispute, 404, "Dispute not found");

      return prisma.$transaction(async (tx) => {
        const updatedDispute = await tx.dispute.update({
          where: { id: dispute.id },
          data: {
            status: request.body.status,
            resolutionNote: request.body.note ?? dispute.resolutionNote,
          },
        });

        if (request.body.status === "REJECTED") {
          await tx.order.update({
            where: { id: dispute.orderId },
            data: {
              status: "COMPLETED",
            },
          });

          await tx.payout.updateMany({
            where: { orderId: dispute.orderId },
            data: {
              status: "APPROVED",
            },
          });
        }

        return updatedDispute;
      });
    },
  );

  app.patch(
    "/:id/resolve",
    {
      preHandler: fastify.authorize(["ADMIN"]),
      schema: {
        tags: ["Disputes"],
        summary: "Resolve a dispute",
        security: [{ bearerAuth: [] }],
        params: z.object({
          id: z.string().cuid(),
        }),
        body: resolveDisputeSchema,
      },
    },
    async (request) => {
      const dispute = await prisma.dispute.findUnique({
        where: { id: request.params.id },
        include: {
          order: true,
        },
      });

      invariant(dispute, 404, "Dispute not found");
      invariant(dispute.status !== "RESOLVED", 400, "Dispute already resolved");

      return prisma.$transaction(async (tx) => {
        const resolutionType = request.body.resolutionType as DisputeResolution;

        const updatedDispute = await tx.dispute.update({
          where: { id: dispute.id },
          data: {
            status: "RESOLVED",
            resolutionType,
            resolutionNote: request.body.resolutionNote,
            resolvedById: request.authUser.sub,
          },
        });

        if (resolutionType === "RELEASE_PAYOUT") {
          await tx.order.update({
            where: { id: dispute.orderId },
            data: {
              status: "COMPLETED",
            },
          });

          await tx.payout.upsert({
            where: { orderId: dispute.orderId },
            update: {
              status: "APPROVED",
            },
            create: {
              orderId: dispute.order.id,
              providerId: dispute.order.providerId,
              amountCents: dispute.order.providerNetCents,
              commissionCents: dispute.order.commissionCents,
              currency: dispute.order.currency,
              status: "APPROVED",
            },
          });
        }

        if (resolutionType === "REFUND_CUSTOMER") {
          await tx.order.update({
            where: { id: dispute.orderId },
            data: {
              status: "REFUNDED",
            },
          });

          await tx.payout.updateMany({
            where: { orderId: dispute.orderId },
            data: {
              status: "CANCELLED",
            },
          });
        }

        await tx.chatMessage.create({
          data: {
            orderId: dispute.orderId,
            senderId: dispute.order.providerId,
            kind: "SYSTEM",
            content: `Disputa resolvida com acao ${resolutionType}.`,
          },
        });

        return updatedDispute;
      });
    },
  );
};

