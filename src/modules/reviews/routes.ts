import { Prisma } from "@prisma/client";
import type { FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";

import { prisma } from "../../lib/prisma.js";
import { AppError, invariant } from "../../lib/errors.js";
import { getOrderOrThrow, assertOrderParticipant } from "../orders/service.js";

const createReviewSchema = z.object({
  orderId: z.string().cuid(),
  revieweeId: z.string().cuid().optional(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1_000).optional(),
});

export const reviewsRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  app.post(
    "/",
    {
      preHandler: fastify.authenticate,
      schema: {
        tags: ["Reviews"],
        summary: "Create a review for a completed order",
        security: [{ bearerAuth: [] }],
        body: createReviewSchema,
      },
    },
    async (request, reply) => {
      const order = await getOrderOrThrow(request.body.orderId);
      assertOrderParticipant(order, request.authUser);

      invariant(order.status === "COMPLETED", 400, "Only completed orders can be reviewed");
      invariant(
        !order.dispute || order.dispute.status === "RESOLVED" || order.dispute.status === "REJECTED",
        400,
        "Orders under dispute cannot be reviewed",
      );

      const defaultRevieweeId = request.authUser.sub === order.customerId ? order.providerId : order.customerId;
      const revieweeId = request.body.revieweeId ?? defaultRevieweeId;

      invariant(revieweeId !== request.authUser.sub, 400, "You cannot review yourself");
      invariant([order.customerId, order.providerId].includes(revieweeId), 400, "Reviewee must be an order participant");

      let review;
      try {
        review = await prisma.review.create({
          data: {
            orderId: order.id,
            reviewerId: request.authUser.sub,
            revieweeId,
            rating: request.body.rating,
            comment: request.body.comment,
          },
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new AppError(409, "You have already reviewed this order");
        }

        throw error;
      }

      if (revieweeId === order.providerId) {
        const aggregate = await prisma.review.aggregate({
          where: { revieweeId },
          _avg: { rating: true },
        });

        await prisma.providerProfile.update({
          where: { userId: revieweeId },
          data: {
            averageRating: aggregate._avg.rating ?? 0,
          },
        });
      }

      return reply.status(201).send(review);
    },
  );

  app.get(
    "/user/:userId",
    {
      schema: {
        tags: ["Reviews"],
        summary: "List reviews for a user",
        params: z.object({
          userId: z.string().cuid(),
        }),
      },
    },
    async (request) =>
      prisma.review.findMany({
        where: {
          revieweeId: request.params.userId,
        },
        include: {
          reviewer: {
            select: {
              id: true,
              fullName: true,
              role: true,
            },
          },
          order: {
            select: {
              id: true,
              service: {
                select: {
                  id: true,
                  title: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
  );
};
