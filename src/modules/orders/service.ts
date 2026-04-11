import type { Prisma, PrismaClient } from "@prisma/client";

import { prisma } from "../../lib/prisma.js";
import { AppError, invariant } from "../../lib/errors.js";
import { calculateMarketplaceAmounts } from "../../lib/pricing.js";
import { assertOrderTransition } from "../../lib/order-state.js";
import { getWeekdayAndMinutes } from "../../lib/time.js";
import type { AuthTokenPayload, OrderStatus } from "../../lib/domain.js";

type DbClient = PrismaClient | Prisma.TransactionClient;

export const orderDetailInclude = {
  service: true,
  customer: {
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
    },
  },
  provider: {
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      providerProfile: true,
    },
  },
  reviews: {
    select: {
      id: true,
      reviewerId: true,
      revieweeId: true,
      rating: true,
      comment: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  },
  dispute: true,
  payout: true,
} satisfies Prisma.OrderInclude;

type OrderDetail = Prisma.OrderGetPayload<{
  include: typeof orderDetailInclude;
}>;

export async function getOrderOrThrow(orderId: string, db: DbClient = prisma): Promise<OrderDetail> {
  const order = await db.order.findUnique({
    where: { id: orderId },
    include: orderDetailInclude,
  });

  invariant(order, 404, "Order not found");

  return order;
}

export function assertOrderParticipant(order: OrderDetail, authUser: AuthTokenPayload): void {
  const isOwner =
    authUser.role === "ADMIN" ||
    order.customerId === authUser.sub ||
    order.providerId === authUser.sub;

  invariant(isOwner, 403, "You cannot access this order");
}

async function assertProviderAvailability(
  db: DbClient,
  providerId: string,
  scheduledStart: Date,
  scheduledEnd: Date,
  excludeOrderId?: string,
): Promise<void> {
  const profile = await db.providerProfile.findUnique({
    where: { userId: providerId },
    include: {
      availability: {
        where: { active: true },
      },
    },
  });

  invariant(profile, 404, "Provider profile not found");

  const hasAvailability = profile.availability.some((slot) => {
    const start = getWeekdayAndMinutes(scheduledStart, slot.timezone);
    const end = getWeekdayAndMinutes(scheduledEnd, slot.timezone);

    return (
      start.dayOfWeek === slot.dayOfWeek &&
      end.dayOfWeek === slot.dayOfWeek &&
      start.minutes >= slot.startMinutes &&
      end.minutes <= slot.endMinutes
    );
  });

  invariant(hasAvailability, 400, "Requested schedule is outside provider availability");

  const conflictingOrder = await db.order.findFirst({
    where: {
      id: excludeOrderId ? { not: excludeOrderId } : undefined,
      providerId,
      status: {
        in: ["ACCEPTED", "IN_PROGRESS"],
      },
      scheduledStart: {
        lt: scheduledEnd,
      },
      scheduledEnd: {
        gt: scheduledStart,
      },
    },
  });

  invariant(!conflictingOrder, 409, "Provider already has another accepted job in this time slot");
}

export async function createOrder(params: {
  actor: AuthTokenPayload;
  serviceId: string;
  scheduledStart: Date;
  notes?: string;
  customerId?: string;
}): Promise<OrderDetail> {
  const { actor, serviceId, scheduledStart, notes, customerId } = params;

  const service = await prisma.service.findUnique({
    where: { id: serviceId },
    include: {
      provider: {
        select: {
          id: true,
          role: true,
          status: true,
        },
      },
    },
  });

  invariant(service, 404, "Service not found");
  invariant(service.status === "PUBLISHED" || actor.role === "ADMIN", 400, "Service is not available");
  invariant(service.provider.role === "PROVIDER", 400, "Selected service does not belong to a provider");
  invariant(service.provider.status === "ACTIVE", 400, "Provider is not active");

  const resolvedCustomerId = actor.role === "ADMIN" ? customerId : actor.sub;

  invariant(resolvedCustomerId, 400, "Customer is required");
  invariant(actor.role === "ADMIN" || actor.role === "CUSTOMER", 403, "Only customers can create orders");
  invariant(scheduledStart.getTime() > Date.now(), 400, "Scheduled start must be in the future");

  const scheduledEnd = new Date(scheduledStart.getTime() + service.durationMinutes * 60_000);
  const financials = calculateMarketplaceAmounts(service.priceCents);

  await assertProviderAvailability(prisma, service.providerId, scheduledStart, scheduledEnd);

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.create({
      data: {
        serviceId: service.id,
        customerId: resolvedCustomerId,
        providerId: service.providerId,
        notes,
        scheduledStart,
        scheduledEnd,
        currency: service.currency,
        servicePriceCents: financials.servicePriceCents,
        commissionPercent: financials.commissionPercent,
        commissionCents: financials.commissionCents,
        providerNetCents: financials.providerNetCents,
      },
      include: orderDetailInclude,
    });

    await tx.chatMessage.create({
      data: {
        orderId: order.id,
        senderId: service.providerId,
        kind: "SYSTEM",
        content: "Pedido criado e aguardando confirmacao do prestador.",
      },
    });

    return order;
  });
}

function assertActorCanChangeStatus(order: OrderDetail, authUser: AuthTokenPayload, nextStatus: OrderStatus): void {
  if (authUser.role === "ADMIN") {
    return;
  }

  if (authUser.role === "CUSTOMER") {
    invariant(order.customerId === authUser.sub, 403, "Only the customer can change this order");
    invariant(nextStatus === "CANCELLED", 403, "Customers can only cancel orders");
    return;
  }

  if (authUser.role === "PROVIDER") {
    invariant(order.providerId === authUser.sub, 403, "Only the provider can change this order");
    invariant(
      ["ACCEPTED", "REJECTED", "IN_PROGRESS", "COMPLETED"].includes(nextStatus),
      403,
      "Providers cannot set this status",
    );
    return;
  }

  throw new AppError(403, "Forbidden");
}

export async function changeOrderStatus(params: {
  orderId: string;
  nextStatus: OrderStatus;
  actor: AuthTokenPayload;
}): Promise<OrderDetail> {
  const { orderId, nextStatus, actor } = params;

  const order = await getOrderOrThrow(orderId);
  assertOrderParticipant(order, actor);
  assertActorCanChangeStatus(order, actor, nextStatus);
  assertOrderTransition(order.status, nextStatus);

  if (nextStatus === "ACCEPTED") {
    await assertProviderAvailability(prisma, order.providerId, order.scheduledStart, order.scheduledEnd, order.id);
  }

  return prisma.$transaction(async (tx) => {
    const updates: Prisma.OrderUpdateInput = {
      status: nextStatus,
    };

    if (nextStatus === "COMPLETED") {
      updates.completedAt = new Date();
    }

    if (nextStatus === "CANCELLED" || nextStatus === "REJECTED") {
      updates.cancelledAt = new Date();
    }

    const updatedOrder = await tx.order.update({
      where: { id: orderId },
      data: updates,
      include: orderDetailInclude,
    });

    if (nextStatus === "COMPLETED" && order.status !== "COMPLETED") {
      await tx.payout.upsert({
        where: { orderId },
        update: {
          amountCents: updatedOrder.providerNetCents,
          commissionCents: updatedOrder.commissionCents,
          currency: updatedOrder.currency,
          status: "PENDING",
        },
        create: {
          orderId,
          providerId: updatedOrder.providerId,
          amountCents: updatedOrder.providerNetCents,
          commissionCents: updatedOrder.commissionCents,
          currency: updatedOrder.currency,
          status: "PENDING",
        },
      });

      await tx.providerProfile.update({
        where: { userId: updatedOrder.providerId },
        data: {
          completedOrders: {
            increment: 1,
          },
        },
      });
    }

    if (nextStatus === "REFUNDED") {
      await tx.payout.updateMany({
        where: { orderId },
        data: { status: "CANCELLED" },
      });
    }

    await tx.chatMessage.create({
      data: {
        orderId,
        senderId: updatedOrder.providerId,
        kind: "SYSTEM",
        content: `Status do pedido atualizado para ${nextStatus}.`,
      },
    });

    return updatedOrder;
  });
}

export async function assertOrderCanReceiveChat(orderId: string, authUser: AuthTokenPayload): Promise<OrderDetail> {
  const order = await getOrderOrThrow(orderId);
  assertOrderParticipant(order, authUser);

  invariant(order.status !== "CANCELLED" && order.status !== "REJECTED", 400, "This order is closed for chat");

  return order;
}
