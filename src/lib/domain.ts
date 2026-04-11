export const USER_ROLES = ["CUSTOMER", "PROVIDER", "ADMIN"] as const;
export const USER_STATUSES = ["ACTIVE", "PENDING_VERIFICATION", "SUSPENDED"] as const;
export const SERVICE_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export const ORDER_STATUSES = [
  "PENDING",
  "ACCEPTED",
  "REJECTED",
  "CANCELLED",
  "IN_PROGRESS",
  "COMPLETED",
  "DISPUTED",
  "REFUNDED",
] as const;
export const MESSAGE_KINDS = ["TEXT", "SYSTEM"] as const;
export const DISPUTE_STATUSES = ["OPEN", "UNDER_REVIEW", "RESOLVED", "REJECTED"] as const;
export const DISPUTE_RESOLUTIONS = ["NONE", "RELEASE_PAYOUT", "REFUND_CUSTOMER"] as const;
export const PAYOUT_STATUSES = ["PENDING", "HOLD", "APPROVED", "PAID", "FAILED", "CANCELLED"] as const;

export type UserRole = (typeof USER_ROLES)[number];
export type UserStatus = (typeof USER_STATUSES)[number];
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type MessageKind = (typeof MESSAGE_KINDS)[number];
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number];
export type DisputeResolution = (typeof DISPUTE_RESOLUTIONS)[number];
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export interface AuthTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  type: "access" | "refresh";
  tokenId?: string;
}

