export interface AvailableProfessionalOption {
  id: string;
  fullName: string;
  salonName: string;
  locationAddress: string;
  fixedPriceCents: number;
  durationMinutes: number;
}

export interface BotSession {
  phone: string;
  step: "ASK_NAME" | "ASK_SERVICE" | "ASK_START" | "ASK_PROFESSIONAL" | "ASK_CONFIRMATION" | "DONE";
  customerName?: string;
  serviceCode?: string;
  serviceName?: string;
  startAtIso?: string;
  availableProfessionals?: AvailableProfessionalOption[];
  selectedProfessionalId?: string;
  requestMode?: "SELECTED_PROFESSIONAL" | "FIRST_AVAILABLE";
  bookingRequestId?: string;
}

const sessions = new Map<string, BotSession>();

export function getSession(phone: string) {
  return sessions.get(phone);
}

export function saveSession(session: BotSession) {
  sessions.set(session.phone, session);
  return session;
}

export function clearSession(phone: string) {
  sessions.delete(phone);
}
