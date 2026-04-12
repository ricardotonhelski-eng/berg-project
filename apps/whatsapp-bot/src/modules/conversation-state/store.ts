import { clearBotSession, getBotSession, saveBotSession } from "../../adapters/api-client";
import type { AvailableProfessional, BotSessionPayload } from "../../adapters/api-client";

export interface AvailableProfessionalOption extends AvailableProfessional {}

export interface BotSession extends BotSessionPayload {
  phone: string;
}

export async function getSession(phone: string) {
  const response = await getBotSession(phone);
  return response.session;
}

export async function saveSession(session: BotSession) {
  const response = await saveBotSession(session.phone, {
    step: session.step,
    customerName: session.customerName,
    serviceCode: session.serviceCode,
    serviceName: session.serviceName,
    startAtIso: session.startAtIso,
    availableProfessionals: session.availableProfessionals,
    selectedProfessionalId: session.selectedProfessionalId,
    requestMode: session.requestMode,
    bookingRequestId: session.bookingRequestId
  });

  return response.session;
}

export async function clearSession(phone: string) {
  await clearBotSession(phone);
}
