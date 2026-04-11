export type UserRole = "CUSTOMER" | "PROVIDER" | "ADMIN";
export type OrderStatus =
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "CANCELLED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "DISPUTED"
  | "REFUNDED";

export interface ProviderProfile {
  id: string;
  headline?: string | null;
  documentNumber?: string | null;
  payoutAccountRef?: string | null;
  city?: string | null;
  state?: string | null;
  averageRating: number;
  completedOrders: number;
}

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  providerProfile?: ProviderProfile | null;
}

export interface ServiceSummary {
  id: string;
  providerId: string;
  title: string;
  description: string;
  category: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  priceCents: number;
  durationMinutes: number;
  currency: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderSummary extends AuthUser {
  providerProfile: ProviderProfile | null;
  services: ServiceSummary[];
}

export interface Service extends ServiceSummary {
  provider?: {
    id: string;
    fullName: string;
    providerProfile?: ProviderProfile | null;
  };
}

export interface AvailabilitySlot {
  id: string;
  dayOfWeek: number;
  startMinutes: number;
  endMinutes: number;
  timezone: string;
  active: boolean;
}

export interface OrderParty {
  id: string;
  fullName: string;
  email: string;
  role?: UserRole;
  providerProfile?: ProviderProfile | null;
}

export interface OrderReview {
  id: string;
  reviewerId: string;
  revieweeId: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
}

export interface OrderPayout {
  id: string;
  orderId: string;
  status: "PENDING" | "HOLD" | "APPROVED" | "PAID" | "FAILED" | "CANCELLED";
  amountCents: number;
  commissionCents: number;
  currency: string;
  processedAt?: string | null;
  externalReference?: string | null;
}

export interface OrderDispute {
  id: string;
  status: "OPEN" | "UNDER_REVIEW" | "RESOLVED" | "REJECTED";
  resolutionType: "NONE" | "RELEASE_PAYOUT" | "REFUND_CUSTOMER";
  reason: string;
  resolutionNote?: string | null;
}

export interface Order {
  id: string;
  status: OrderStatus;
  notes?: string | null;
  scheduledStart: string;
  scheduledEnd: string;
  currency: string;
  servicePriceCents: number;
  commissionPercent: number;
  commissionCents: number;
  providerNetCents: number;
  completedAt?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
  service: ServiceSummary;
  customer: OrderParty;
  provider: OrderParty;
  reviews: OrderReview[];
  dispute?: OrderDispute | null;
  payout?: OrderPayout | null;
}

export interface ChatMessage {
  id: string;
  orderId: string;
  senderId: string;
  kind: "TEXT" | "SYSTEM";
  content: string;
  createdAt: string;
  readAt?: string | null;
  sender: {
    id: string;
    fullName: string;
    role: UserRole;
  };
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface ApiErrorPayload {
  message?: string;
  details?: unknown;
}

