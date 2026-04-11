import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { prisma } from "../../lib/prisma.js";
import { assertOrderCanReceiveChat } from "../orders/service.js";

const orderParamsSchema = z.object({
  orderId: z.string().cuid(),
});

const createMessageSchema = z.object({
  content: z.string().min(1).max(2_000),
});

export const chatRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.get(
    "/orders/:orderId/messages",
    {
      preHandler: fastify.authenticate,
      schema: {
        tags: ["Chat"],
        summary: "List order chat messages",
        security: [{ bearerAuth: [] }],
        params: orderParamsSchema,
      },
    },
    async (request) => {
      await assertOrderCanReceiveChat(request.params.orderId, request.authUser);

      return prisma.chatMessage.findMany({
        where: {
          orderId: request.params.orderId,
        },
        include: {
          sender: {
            select: {
              id: true,
              fullName: true,
              role: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      });
    },
  );

  app.post(
    "/orders/:orderId/messages",
    {
      preHandler: fastify.authenticate,
      schema: {
        tags: ["Chat"],
        summary: "Send a chat message inside an order",
        security: [{ bearerAuth: [] }],
        params: orderParamsSchema,
        body: createMessageSchema,
      },
    },
    async (request, reply) => {
      await assertOrderCanReceiveChat(request.params.orderId, request.authUser);

      const message = await prisma.chatMessage.create({
        data: {
          orderId: request.params.orderId,
          senderId: request.authUser.sub,
          kind: "TEXT",
          content: request.body.content,
        },
        include: {
          sender: {
            select: {
              id: true,
              fullName: true,
              role: true,
            },
          },
        },
      });

      return reply.status(201).send(message);
    },
  );
};

