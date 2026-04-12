import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";

import { AppError, invariant } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { cancelAppointment, completeAppointment, rescheduleAppointment } from "../../shared/appointments";
import { processExpiredOffers } from "../../shared/booking";

const agendaQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional()
});

function getAgendaRange(query: z.infer<typeof agendaQuerySchema>) {
  return {
    from: query.from ?? new Date(Date.now() - 12 * 60 * 60 * 1000),
    to: query.to ?? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
  };
}

export const appointmentRoutes: FastifyPluginAsync = async (app) => {
  app.get("/me/agenda", { preHandler: app.authenticate }, async (request) => {
    await processExpiredOffers();

    const query = agendaQuerySchema.parse(request.query);
    const range = getAgendaRange(query);

    const [availability, appointments] = await Promise.all([
      prisma.availabilityRule.findMany({
        where: {
          professionalId: request.userContext!.professionalId
        },
        orderBy: [{ weekday: "asc" }, { startMinutes: "asc" }]
      }),
      prisma.appointment.findMany({
        where: {
          professionalId: request.userContext!.professionalId,
          startAt: { gte: range.from },
          endAt: { lte: range.to }
        },
        include: {
          customer: true,
          service: true
        },
        orderBy: {
          startAt: "asc"
        }
      })
    ]);

    return { availability, appointments };
  });

  app.get("/me/appointments/:id", { preHandler: app.authenticate }, async (request) => {
    await processExpiredOffers();

    const params = z.object({ id: z.string().cuid() }).parse(request.params);

    const appointment = await prisma.appointment.findUnique({
      where: {
        id: params.id
      },
      include: {
        customer: true,
        professional: true,
        service: true,
        conversation: {
          include: {
            messages: {
              orderBy: {
                createdAt: "asc"
              }
            }
          }
        },
        review: true
      }
    });

    invariant(appointment, 404, "Appointment not found");
    invariant(appointment.professionalId === request.userContext!.professionalId, 403, "Forbidden");

    return appointment;
  });

  app.post("/me/appointments/:id/complete", { preHandler: app.authenticate }, async (request) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    const appointment = await completeAppointment(params.id, request.userContext!.professionalId);
    request.log.info(
      {
        appointmentId: params.id,
        professionalId: request.userContext!.professionalId
      },
      "Appointment completed"
    );

    return appointment;
  });

  app.post("/public/appointments/:id/cancel", async (request) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    const body = z
      .object({
        whatsappNumber: z.string().min(8),
        note: z.string().max(300).optional()
      })
      .parse(request.body);

    const appointment = await cancelAppointment({
      appointmentId: params.id,
      whatsappNumber: body.whatsappNumber,
      note: body.note
    });
    request.log.info(
      {
        appointmentId: params.id,
        whatsappNumber: body.whatsappNumber
      },
      "Appointment cancelled"
    );

    return appointment;
  });

  app.post("/public/appointments/:id/reschedule", async (request) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    const body = z
      .object({
        whatsappNumber: z.string().min(8),
        newStartAt: z.coerce.date()
      })
      .parse(request.body);

    const result = await rescheduleAppointment({
      appointmentId: params.id,
      whatsappNumber: body.whatsappNumber,
      newStartAt: body.newStartAt
    });
    request.log.info(
      {
        appointmentId: params.id,
        whatsappNumber: body.whatsappNumber,
        nextBookingRequestId: result.nextBookingRequest.id
      },
      "Appointment rescheduled"
    );

    return result;
  });

  app.post("/public/appointments/:id/review", async (request, reply) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    const body = z
      .object({
        whatsappNumber: z.string().min(8),
        rating: z.number().int().min(1).max(5),
        comment: z.string().max(500).optional()
      })
      .parse(request.body);

    const appointment = await prisma.appointment.findUnique({
      where: {
        id: params.id
      },
      include: {
        customer: true
      }
    });

    if (!appointment || appointment.customer.whatsappNumber !== body.whatsappNumber) {
      throw new AppError(404, "Appointment not found");
    }

    invariant(appointment.status === "COMPLETED", 409, "Appointment is not completed yet");

    const review = await prisma.review.create({
      data: {
        appointmentId: appointment.id,
        rating: body.rating,
        comment: body.comment
      }
    });

    return reply.status(201).send(review);
  });
};
