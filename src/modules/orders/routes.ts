import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { prisma } from "../../lib/prisma.js";
import { invariant } from "../../lib/errors.js";
import { ORDER_STATUSES } from "../../lib/domain.js";
import { createOrder, changeOrderStatus, getOrderOrThrow, assertOrderParticipant } from "./service.js";

const createOrderSchema = z.object({
  serviceId: z.string().cuid(),
  customerId: z.string().cuid().optional(),
  scheduledStart: z.string().datetime({ offset: true }),
  notes: z.string().max(500).optional(),
});

const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
});

const listMyOrdersSchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
});

export const ordersRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.post(
    "/",
    {
      preHandler: fastify.authorize(["CUSTOMER", "ADMIN"]),
      schema: {
        tags: ["Orders"],
        summary: "Create an order",
        security: [{ bearerAuth: [] }],
        body: createOrderSchema,
      },
    },
    async (request, reply) => {
      const order = await createOrder({
        actor: request.authUser,
        serviceId: request.body.serviceId,
        customerId: request.body.customerId,
        scheduledStart: new Date(request.body.scheduledStart),
        notes: request.body.notes,
      });

      return reply.status(201).send(order);
    },
  );

  app.get(
    "/me",
    {
      preHandler: fastify.authenticate,
      schema: {
        tags: ["Orders"],
        summary: "List orders for current user",
        security: [{ bearerAuth: [] }],
        querystring: listMyOrdersSchema,
      },
    },
    async (request) => {
      if (request.authUser.role === "ADMIN") {
        return prisma.order.findMany({
          where: {
            status: request.query.status,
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
          orderBy: { createdAt: "desc" },
        });
      }

      const where =
        request.authUser.role === "PROVIDER"
          ? {
              providerId: request.authUser.sub,
              status: request.query.status,
            }
          : {
              customerId: request.authUser.sub,
              status: request.query.status,
            };

      return prisma.order.findMany({
        where,
        include: {
          service: true,
          customer: {
            select: { id: true, fullName: true, email: true },
          },
          provider: {
            select: { id: true, fullName: true, email: true },
          },
          reviews: {
            select: {
              id: true,
              reviewerId: true,
              revieweeId: true,
              rating: true,
              comment: true,
              createdAt: true,
            },
            orderBy: {
              createdAt: "desc",
            },
          },
          payout: true,
          dispute: true,
        },
        orderBy: { createdAt: "desc" },
      });
    },
  );

  app.get(
    "/:id",
    {
      preHandler: fastify.authenticate,
      schema: {
        tags: ["Orders"],
        summary: "Get order detail",
        security: [{ bearerAuth: [] }],
        params: z.object({
          id: z.string().cuid(),
        }),
      },
    },
    async (request) => {
      const order = await getOrderOrThrow(request.params.id);
      assertOrderParticipant(order, request.authUser);
      return order;
    },
  );

  app.patch(
    "/:id/status",
    {
      preHandler: fastify.authenticate,
      schema: {
        tags: ["Orders"],
        summary: "Update order status",
        security: [{ bearerAuth: [] }],
        params: z.object({
          id: z.string().cuid(),
        }),
        body: updateOrderStatusSchema,
      },
    },
    async (request) => {
      invariant(request.body.status !== "DISPUTED", 400, "Use /disputes to open a dispute");

      return changeOrderStatus({
        orderId: request.params.id,
        nextStatus: request.body.status,
        actor: request.authUser,
      });
    },
  );
};
