import { env } from "../config/env";

async function apiRequest<T>(path: string, options?: RequestInit) {
  const headers = {
    ...(options?.headers ?? {})
  } as Record<string, string>;

  if (options?.body !== undefined && !headers["content-type"]) {
    headers["content-type"] = "application/json";
  }

  const response = await fetch(`${env.API_BASE_URL}${path}`, {
    ...options,
    headers
  });

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    throw new Error((payload as { message?: string } | null)?.message ?? `API request failed with status ${response.status}`);
  }

  return payload as T;
}

function internalHeaders() {
  return {
    "x-bot-secret": env.BOT_SHARED_SECRET
  };
}

export interface ServiceOption {
  code: string;
  name: string;
  durationMinutes: number;
  fixedPriceCents: number;
}

export interface AvailableProfessional {
  id: string;
  fullName: string;
  salonName: string;
  locationAddress: string;
  fixedPriceCents: number;
  durationMinutes: number;
}

export interface BookingRequestResponse {
  id: string;
  status: string;
}

export interface BotSessionPayload {
  phone: string;
  step: "ASK_NAME" | "ASK_SERVICE" | "ASK_START" | "ASK_PROFESSIONAL" | "ASK_CONFIRMATION" | "DONE";
  customerName?: string;
  serviceCode?: string;
  serviceName?: string;
  startAtIso?: string;
  availableProfessionals?: AvailableProfessional[];
  selectedProfessionalId?: string;
  requestMode?: "SELECTED_PROFESSIONAL" | "FIRST_AVAILABLE";
  bookingRequestId?: string;
}

export interface PendingNotification {
  id: string;
  whatsappNumber: string;
  kind: string;
  body: string;
  status: "PENDING" | "SENT" | "FAILED";
  attempts: number;
  nextAttemptAt: string;
  appointmentId?: string | null;
  bookingRequestId?: string | null;
}

export function getServices() {
  return apiRequest<ServiceOption[]>("/public/services");
}

export function getAvailableProfessionals(serviceCode: string, startAtIso: string) {
  const params = new URLSearchParams({
    serviceCode,
    startAt: startAtIso
  });

  return apiRequest<AvailableProfessional[]>(`/public/professionals/available?${params.toString()}`);
}

export function createBookingRequest(input: {
  customerName: string;
  whatsappNumber: string;
  serviceCode: string;
  startAt: string;
  requestMode: "SELECTED_PROFESSIONAL" | "FIRST_AVAILABLE";
  preferredProfessionalId?: string;
}) {
  return apiRequest<BookingRequestResponse>("/public/booking-requests", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function cancelBookingRequest(requestId: string, whatsappNumber: string) {
  return apiRequest(`/public/booking-requests/${requestId}/cancel`, {
    method: "POST",
    body: JSON.stringify({ whatsappNumber })
  });
}

export function cancelAppointment(appointmentId: string, whatsappNumber: string, note?: string) {
  return apiRequest(`/public/appointments/${appointmentId}/cancel`, {
    method: "POST",
    body: JSON.stringify({ whatsappNumber, note })
  });
}

export function rescheduleAppointment(appointmentId: string, whatsappNumber: string, newStartAt: string) {
  return apiRequest<{ cancelledAppointmentId: string; nextBookingRequest: BookingRequestResponse }>(
    `/public/appointments/${appointmentId}/reschedule`,
    {
      method: "POST",
      body: JSON.stringify({ whatsappNumber, newStartAt })
    }
  );
}

export function getBotSession(phone: string) {
  return apiRequest<{ session: BotSessionPayload | null }>(`/internal/bot/sessions/${phone}`, {
    headers: internalHeaders()
  });
}

export function saveBotSession(phone: string, session: Omit<BotSessionPayload, "phone">) {
  return apiRequest<{ session: BotSessionPayload }>(`/internal/bot/sessions/${phone}`, {
    method: "PUT",
    headers: internalHeaders(),
    body: JSON.stringify(session)
  });
}

export function clearBotSession(phone: string) {
  return apiRequest<null>(`/internal/bot/sessions/${phone}`, {
    method: "DELETE",
    headers: internalHeaders()
  });
}

export function processExpiredDispatchOffers() {
  return apiRequest<{ expiredOffers: number; unfulfilledRequests: number }>("/internal/dispatch/process-expired", {
    method: "POST",
    headers: internalHeaders()
  });
}

export function getPendingNotifications(limit = 20) {
  return apiRequest<PendingNotification[]>(`/internal/notifications/pending?limit=${limit}`, {
    headers: internalHeaders()
  });
}

export function markNotificationSent(notificationId: string, input?: { providerMessageId?: string; httpStatus?: number }) {
  return apiRequest(`/internal/notifications/${notificationId}/sent`, {
    method: "POST",
    headers: internalHeaders(),
    body: JSON.stringify(input ?? {})
  });
}

export function markNotificationFailed(notificationId: string, input: { errorMessage: string; httpStatus?: number }) {
  return apiRequest(`/internal/notifications/${notificationId}/failed`, {
    method: "POST",
    headers: internalHeaders(),
    body: JSON.stringify(input)
  });
}
