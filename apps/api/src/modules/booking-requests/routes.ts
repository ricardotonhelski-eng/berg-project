import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";

import { prisma } from "../../lib/prisma";
import { cancelBookingRequest, createBookingRequest, processExpiredOffers } from "../../shared/booking";

const createBookingRequestSchema = z.object({
  customerName: z.string().min(2),
  whatsappNumber: z.string().min(8),
  serviceCode: z.string().min(1),
  startAt: z.coerce.date(),
  requestMode: z.enum(["SELECTED_PROFESSIONAL", "FIRST_AVAILABLE"]),
  preferredProfessionalId: z.string().cuid().optional()
});

export const bookingRequestRoutes: FastifyPluginAsync = async (app) => {
  app.post("/public/booking-requests", async (request, reply) => {
    const body = createBookingRequestSchema.parse(request.body);
    const bookingRequest = await createBookingRequest(body);

    return reply.status(201).send(bookingRequest);
  });

  app.get("/public/booking-requests/:id", async (request) => {
    await processExpiredOffers();

    const params = z.object({ id: z.string().cuid() }).parse(request.params);

    return prisma.bookingRequest.findUniqueOrThrow({
      where: {
        id: params.id
      },
      include: {
        customer: true,
        requestedService: true,
        assignedProfessional: true,
        appointment: true,
        offers: {
          include: {
            professional: true
          },
          orderBy: {
            createdAt: "asc"
          }
        }
      }
    });
  });

  app.post("/public/booking-requests/:id/cancel", async (request) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    const body = z.object({ whatsappNumber: z.string().min(8) }).parse(request.body);

    return cancelBookingRequest(params.id, body.whatsappNumber);
  });
};
