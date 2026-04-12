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
    const appointment = await acceptOffer(params.id, request.userContext!.professionalId);
    request.log.info(
      {
        offerId: params.id,
        professionalId: request.userContext!.professionalId,
        appointmentId: appointment.id
      },
      "Offer accepted"
    );

    return appointment;
  });

  app.post("/me/offers/:id/reject", { preHandler: app.authenticate }, async (request) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    const offer = await rejectOffer(params.id, request.userContext!.professionalId);
    request.log.info(
      {
        offerId: params.id,
        professionalId: request.userContext!.professionalId,
        bookingRequestId: offer.bookingRequestId
      },
      "Offer rejected"
    );

    return offer;
  });
};
