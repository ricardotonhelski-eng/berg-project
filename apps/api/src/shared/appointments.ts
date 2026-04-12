import { AppError, invariant } from "../lib/errors";
import {
  buildAppointmentCancelledMessage,
  buildAppointmentCompletedMessage,
  buildAppointmentRescheduledMessage,
  enqueueNotification
} from "../lib/notifications";
import { prisma } from "../lib/prisma";
import { createRescheduledBookingRequest, processExpiredOffers } from "./booking";

async function appendSystemMessage(conversationId: string | undefined, body: string) {
  if (!conversationId) {
    return;
  }

  await prisma.message.create({
    data: {
      conversationId,
      senderType: "SYSTEM",
      senderName: "Sistema",
      channel: "SYSTEM",
      body
    }
  });
}

export async function completeAppointment(appointmentId: string, professionalId: string) {
  return prisma.$transaction(async (tx) => {
    const appointment = await tx.appointment.findUnique({
      where: {
        id: appointmentId
      },
      include: {
        customer: true,
        service: true,
        conversation: true
      }
    });

    invariant(appointment, 404, "Appointment not found");
    invariant(appointment.professionalId === professionalId, 403, "Forbidden");
    invariant(appointment.status === "CONFIRMED", 409, "Appointment cannot be completed");

    const updatedAppointment = await tx.appointment.update({
      where: {
        id: appointment.id
      },
      data: {
        status: "COMPLETED",
        completedAt: new Date()
      }
    });

    if (appointment.conversation) {
      await tx.message.create({
        data: {
          conversationId: appointment.conversation.id,
          senderType: "SYSTEM",
          senderName: "Sistema",
          channel: "SYSTEM",
          body: "Atendimento marcado como concluido."
        }
      });
    }

    await enqueueNotification(tx, {
      whatsappNumber: appointment.customer.whatsappNumber,
      customerId: appointment.customerId,
      appointmentId: appointment.id,
      bookingRequestId: appointment.bookingRequestId,
      kind: "APPOINTMENT_COMPLETED",
      body: buildAppointmentCompletedMessage({
        serviceName: appointment.service.name
      })
    });

    return updatedAppointment;
  });
}

export async function cancelAppointment(input: {
  appointmentId: string;
  whatsappNumber: string;
  note?: string;
}) {
  await processExpiredOffers();

  return prisma.$transaction(async (tx) => {
    const appointment = await tx.appointment.findUnique({
      where: {
        id: input.appointmentId
      },
      include: {
        customer: true,
        service: true,
        bookingRequest: true,
        conversation: true
      }
    });

    invariant(appointment, 404, "Appointment not found");
    invariant(appointment.customer.whatsappNumber === input.whatsappNumber, 403, "Forbidden");
    invariant(appointment.status === "CONFIRMED", 409, "Appointment can no longer be cancelled");
    invariant(appointment.startAt.getTime() > Date.now(), 409, "Appointment has already started");

    const updatedAppointment = await tx.appointment.update({
      where: {
        id: appointment.id
      },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationNote: input.note
      }
    });

    await tx.bookingRequest.update({
      where: {
        id: appointment.bookingRequestId
      },
      data: {
        status: "CANCELLED"
      }
    });

    if (appointment.conversation) {
      await tx.message.create({
        data: {
          conversationId: appointment.conversation.id,
          senderType: "SYSTEM",
          senderName: "Sistema",
          channel: "SYSTEM",
          body: "Atendimento cancelado pela cliente."
        }
      });
    }

    await enqueueNotification(tx, {
      whatsappNumber: appointment.customer.whatsappNumber,
      customerId: appointment.customerId,
      appointmentId: appointment.id,
      bookingRequestId: appointment.bookingRequestId,
      kind: "APPOINTMENT_CANCELLED",
      body: buildAppointmentCancelledMessage({
        serviceName: appointment.service.name,
        startAt: appointment.startAt
      })
    });

    return updatedAppointment;
  });
}

export async function rescheduleAppointment(input: {
  appointmentId: string;
  whatsappNumber: string;
  newStartAt: Date;
}) {
  await processExpiredOffers();

  return prisma.$transaction(async (tx) => {
    const appointment = await tx.appointment.findUnique({
      where: {
        id: input.appointmentId
      },
      include: {
        customer: true,
        service: true,
        professional: true,
        conversation: true
      }
    });

    invariant(appointment, 404, "Appointment not found");
    invariant(appointment.customer.whatsappNumber === input.whatsappNumber, 403, "Forbidden");
    invariant(appointment.status === "CONFIRMED", 409, "Appointment can no longer be rescheduled");
    invariant(appointment.startAt.getTime() > Date.now(), 409, "Appointment has already started");
    invariant(input.newStartAt.getTime() > Date.now(), 409, "New slot must be in the future");

    const nextBookingRequest = await createRescheduledBookingRequest(tx, {
      customerName: appointment.customer.displayName,
      whatsappNumber: appointment.customer.whatsappNumber,
      serviceCode: appointment.serviceCode,
      startAt: input.newStartAt,
      preferredProfessionalId: appointment.professionalId
    });

    await tx.appointment.update({
      where: {
        id: appointment.id
      },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationNote: `Remarcado para novo pedido ${nextBookingRequest.id}.`
      }
    });

    await tx.bookingRequest.update({
      where: {
        id: appointment.bookingRequestId
      },
      data: {
        status: "CANCELLED"
      }
    });

    if (appointment.conversation) {
      await tx.message.create({
        data: {
          conversationId: appointment.conversation.id,
          senderType: "SYSTEM",
          senderName: "Sistema",
          channel: "SYSTEM",
          body: `Atendimento remarcado. Novo pedido: ${nextBookingRequest.id}.`
        }
      });
    }

    await enqueueNotification(tx, {
      whatsappNumber: appointment.customer.whatsappNumber,
      customerId: appointment.customerId,
      bookingRequestId: nextBookingRequest.id,
      appointmentId: appointment.id,
      kind: "APPOINTMENT_RESCHEDULED",
      body: buildAppointmentRescheduledMessage({
        oldStartAt: appointment.startAt,
        newStartAt: input.newStartAt,
        bookingRequestId: nextBookingRequest.id
      })
    });

    return {
      cancelledAppointmentId: appointment.id,
      nextBookingRequest
    };
  });
}
