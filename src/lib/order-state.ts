import type { OrderStatus } from "./domain.js";

import { AppError } from "./errors.js";

const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["ACCEPTED", "REJECTED", "CANCELLED"],
  ACCEPTED: ["IN_PROGRESS", "CANCELLED", "DISPUTED"],
  REJECTED: [],
  CANCELLED: [],
  IN_PROGRESS: ["COMPLETED", "DISPUTED", "CANCELLED"],
  COMPLETED: ["DISPUTED", "REFUNDED"],
  DISPUTED: ["COMPLETED", "REFUNDED"],
  REFUNDED: [],
};

export function assertOrderTransition(currentStatus: OrderStatus, nextStatus: OrderStatus): void {
  if (currentStatus === nextStatus) {
    return;
  }

  if (!allowedTransitions[currentStatus].includes(nextStatus)) {
    throw new AppError(400, `Cannot change order status from ${currentStatus} to ${nextStatus}`);
  }
}

export function isBlockingOrderStatus(status: OrderStatus): boolean {
  return status === "ACCEPTED" || status === "IN_PROGRESS";
}

