import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";

import { prisma } from "../../lib/prisma";
import { acceptOffer, processExpiredOffers, rejectOffer } from "../../shared/booking";

export const dispatchRoutes: FastifyPluginAsync = async (app) => {
  app.get("/me/offers", { preHandler: app.authenticate }, async (request) => {
    await processExpiredOffers();

    return prisma.dispatchOffer.findMany({
      where: {
        professionalId: request.userContext!.professionalId
      },
      include: {
        bookingRequest: {
          include: {
            customer: true,
            requestedService: true
          }
        }
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }]
    });
  });

  app.post("/me/offers/:id/accept", { preHandler: app.authenticate }, async (request) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    return acceptOffer(params.id, request.userContext!.professionalId);
  });

  app.post("/me/offers/:id/reject", { preHandler: app.authenticate }, async (request) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    return rejectOffer(params.id, request.userContext!.professionalId);
  });
};
