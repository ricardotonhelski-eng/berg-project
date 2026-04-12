import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";

import { AppError, invariant } from "../../lib/errors";
import { prisma } from "../../lib/prisma";

async function getAppointmentForProfessional(appointmentId: string, professionalId: string) {
  const appointment = await prisma.appointment.findUnique({
    where: {
      id: appointmentId
    },
    include: {
      conversation: true,
      customer: true,
      professional: true
    }
  });

  invariant(appointment, 404, "Appointment not found");
  invariant(appointment.professionalId === professionalId, 403, "Forbidden");

  return appointment;
}

export const conversationRoutes: FastifyPluginAsync = async (app) => {
  app.get("/me/appointments/:id/messages", { preHandler: app.authenticate }, async (request) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    const appointment = await getAppointmentForProfessional(params.id, request.userContext!.professionalId);
    invariant(appointment.conversation, 404, "Conversation not found");

    return prisma.message.findMany({
      where: {
        conversationId: appointment.conversation.id
      },
      orderBy: {
        createdAt: "asc"
      }
    });
  });

  app.post("/me/appointments/:id/messages", { preHandler: app.authenticate }, async (request, reply) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    const body = z.object({ body: z.string().min(1).max(1000) }).parse(request.body);
    const appointment = await getAppointmentForProfessional(params.id, request.userContext!.professionalId);
    invariant(appointment.conversation, 404, "Conversation not found");

    const message = await prisma.message.create({
      data: {
        conversationId: appointment.conversation.id,
        senderType: "PROFESSIONAL",
        senderName: appointment.professional.fullName,
        channel: "PRO_APP",
        body: body.body
      }
    });

    request.log.info(
      {
        appointmentId: params.id,
        professionalId: request.userContext!.professionalId,
        channel: "PRO_APP"
      },
      "Professional message created"
    );

    return reply.status(201).send(message);
  });

  app.post("/public/appointments/:id/messages", async (request, reply) => {
    const params = z.object({ id: z.string().cuid() }).parse(request.params);
    const body = z
      .object({
        whatsappNumber: z.string().min(8),
        senderName: z.string().min(2),
        body: z.string().min(1).max(1000)
      })
      .parse(request.body);

    const appointment = await prisma.appointment.findUnique({
      where: {
        id: params.id
      },
      include: {
        customer: true,
        conversation: true
      }
    });

    if (!appointment || appointment.customer.whatsappNumber !== body.whatsappNumber || !appointment.conversation) {
      throw new AppError(404, "Appointment not found");
    }

    const message = await prisma.message.create({
      data: {
        conversationId: appointment.conversation.id,
        senderType: "CUSTOMER",
        senderName: body.senderName,
        channel: "WHATSAPP",
        body: body.body
      }
    });

    request.log.info(
      {
        appointmentId: params.id,
        whatsappNumber: body.whatsappNumber,
        channel: "WHATSAPP"
      },
      "Customer message created"
    );

    return reply.status(201).send(message);
  });
};
