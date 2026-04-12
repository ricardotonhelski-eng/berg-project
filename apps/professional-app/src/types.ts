export interface ProfessionalProfile {
  id: string;
  email: string;
  fullName: string;
  salonName: string;
  locationAddress: string;
  services: Array<{
    code: string;
    name: string;
    enabled: boolean;
  }>;
}

export interface AuthResponse {
  token: string;
  professional: {
    id: string;
    email: string;
    fullName: string;
    salonName: string;
    locationAddress: string;
  };
}

export interface AvailabilityRule {
  id: string;
  weekday: number;
  startMinutes: number;
  endMinutes: number;
  active: boolean;
}

export interface AgendaAppointment {
  id: string;
  status: "CONFIRMED" | "COMPLETED" | "CANCELLED";
  startAt: string;
  endAt: string;
  fixedPriceCents: number;
  cancellationNote?: string | null;
  customer: {
    displayName: string;
  };
  service: {
    name: string;
  };
}

export interface Offer {
  id: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "EXPIRED" | "SUPERSEDED";
  expiresAt: string;
  bookingRequest: {
    id: string;
    requestMode: "SELECTED_PROFESSIONAL" | "FIRST_AVAILABLE";
    requestedStartAt: string;
    requestedEndAt: string;
    customer: {
      displayName: string;
    };
    requestedService: {
      name: string;
      fixedPriceCents: number;
    };
  };
}

export interface Message {
  id: string;
  senderType: "CUSTOMER" | "PROFESSIONAL" | "SYSTEM";
  senderName: string;
  body: string;
  createdAt: string;
}

export interface AppointmentDetail {
  id: string;
  bookingRequestId: string;
  status: "CONFIRMED" | "COMPLETED" | "CANCELLED";
  startAt: string;
  endAt: string;
  fixedPriceCents: number;
  locationAddress: string;
  completedAt?: string | null;
  cancelledAt?: string | null;
  cancellationNote?: string | null;
  customer: {
    displayName: string;
    whatsappNumber: string;
  };
  service: {
    name: string;
  };
  conversation?: {
    id: string;
    messages: Message[];
  } | null;
  review?: {
    rating: number;
    comment?: string | null;
  } | null;
}
