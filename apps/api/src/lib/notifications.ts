import type { BookingRequestMode, NotificationKind } from "../generated/prisma/enums";
import { PrismaClient } from "../generated/prisma/client";

type NotificationClientLike = {
  notification: {
    create: InstanceType<typeof PrismaClient>["notification"]["create"];
  };
};

function formatDateTime(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo"
  }).format(value);
}

export async function enqueueNotification(
  client: NotificationClientLike,
  input: {
    whatsappNumber: string;
    customerId?: string;
    bookingRequestId?: string;
    appointmentId?: string;
    kind: NotificationKind;
    body: string;
  }
) {
  return client.notification.create({
    data: {
      whatsappNumber: input.whatsappNumber,
      customerId: input.customerId,
      bookingRequestId: input.bookingRequestId,
      appointmentId: input.appointmentId,
      kind: input.kind,
      attempts: 0,
      nextAttemptAt: new Date(),
      body: input.body
    }
  });
}

export function buildAppointmentConfirmedMessage(input: {
  professionalName: string;
  serviceName: string;
  startAt: Date;
  locationAddress: string;
  appointmentId: string;
}) {
  return [
    `Seu horario de ${input.serviceName.toLowerCase()} foi confirmado.`,
    `Profissional: ${input.professionalName}.`,
    `Horario: ${formatDateTime(input.startAt)}.`,
    `Local: ${input.locationAddress}.`,
    `Codigo do atendimento: ${input.appointmentId}.`
  ].join(" ");
}

export function buildBookingUnfulfilledMessage(input: {
  requestMode: BookingRequestMode;
  startAt: Date;
  reason: "rejected" | "expired";
}) {
  if (input.requestMode === "SELECTED_PROFESSIONAL") {
    return input.reason === "rejected"
      ? `A profissional escolhida nao conseguiu aceitar o horario ${formatDateTime(input.startAt)}. Voce pode tentar outro horario.`
      : `Nao tivemos confirmacao da profissional escolhida para ${formatDateTime(input.startAt)}. Voce pode tentar outro horario.`;
  }

  return input.reason === "rejected"
    ? `Nenhuma profissional conseguiu aceitar seu pedido para ${formatDateTime(input.startAt)}. Tente outro horario.`
    : `Nao recebemos aceite a tempo para o pedido de ${formatDateTime(input.startAt)}. Tente outro horario.`;
}

export function buildAppointmentCancelledMessage(input: {
  serviceName: string;
  startAt: Date;
}) {
  return `Seu atendimento de ${input.serviceName.toLowerCase()} marcado para ${formatDateTime(input.startAt)} foi cancelado.`;
}

export function buildAppointmentRescheduledMessage(input: {
  oldStartAt: Date;
  newStartAt: Date;
  bookingRequestId: string;
}) {
  return [
    `Seu atendimento de ${formatDateTime(input.oldStartAt)} foi remarcado.`,
    `Novo horario solicitado: ${formatDateTime(input.newStartAt)}.`,
    `Codigo do novo pedido: ${input.bookingRequestId}.`
  ].join(" ");
}

export function buildAppointmentCompletedMessage(input: { serviceName: string }) {
  return `Seu atendimento de ${input.serviceName.toLowerCase()} foi marcado como concluido. Obrigada por escolher o estudio.`;
}
