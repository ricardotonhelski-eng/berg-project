import { env } from "../config/env";

async function apiRequest<T>(path: string, options?: RequestInit) {
  const response = await fetch(`${env.API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...(options?.headers ?? {})
    }
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `API request failed with status ${response.status}`);
  }

  return (await response.json()) as T;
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
