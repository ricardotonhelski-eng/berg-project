import { env } from "../config/env";
import { Prisma } from "../generated/prisma/client";
import { AppError, invariant } from "../lib/errors";
import {
  buildAppointmentConfirmedMessage,
  buildBookingUnfulfilledMessage,
  enqueueNotification
} from "../lib/notifications";
import { prisma } from "../lib/prisma";
import {
  assertProfessionalEligibleForClient,
  getEligibleProfessionalsForClient,
  hasAppointmentConflict,
  toRequestedEndAt
} from "./scheduling";

const OFFER_EXPIRATION_MINUTES = env.OFFER_EXPIRATION_MINUTES;

type PrismaClientLike = Prisma.TransactionClient | typeof prisma;

interface CreateBookingRequestInput {
  customerName: string;
  whatsappNumber: string;
  serviceCode: string;
  startAt: Date;
  requestMode: "SELECTED_PROFESSIONAL" | "FIRST_AVAILABLE";
  preferredProfessionalId?: string;
}

async function createBookingRequestRecord(client: PrismaClientLike, input: CreateBookingRequestInput) {
  const service = await client.serviceDefinition.findUnique({
    where: {
      code: input.serviceCode
    }
  });

  invariant(service?.active, 404, "Service not found");

  const endAt = toRequestedEndAt(input.startAt, service.durationMinutes);

  let eligibleProfessionalIds: string[] = [];

  if (input.requestMode === "SELECTED_PROFESSIONAL") {
    invariant(input.preferredProfessionalId, 400, "Preferred professional is required");

    const isEligible = await assertProfessionalEligibleForClient(
      client,
      input.preferredProfessionalId,
      input.serviceCode,
      input.startAt,
      endAt
    );

    invariant(isEligible, 409, "Selected professional is not available");
    eligibleProfessionalIds = [input.preferredProfessionalId];
  } else {
    const eligibleProfessionals = await getEligibleProfessionalsForClient(client, input.serviceCode, input.startAt, endAt);
    invariant(eligibleProfessionals.length > 0, 409, "No professionals available for this slot");

    eligibleProfessionalIds = eligibleProfessionals.map((professional) => professional.id);
  }

  const expiresAt = new Date(Date.now() + OFFER_EXPIRATION_MINUTES * 60_000);

  const customer = await client.customer.upsert({
    where: {
      whatsappNumber: input.whatsappNumber
    },
    update: {
      displayName: input.customerName
    },
    create: {
      whatsappNumber: input.whatsappNumber,
      displayName: input.customerName
    }
  });

  const bookingRequest = await client.bookingRequest.create({
    data: {
      customerId: customer.id,
      requestedServiceCode: input.serviceCode,
      requestedStartAt: input.startAt,
      requestedEndAt: endAt,
      requestMode: input.requestMode,
      preferredProfessionalId: input.preferredProfessionalId
    }
  });

  await client.dispatchOffer.createMany({
    data: eligibleProfessionalIds.map((professionalId) => ({
      bookingRequestId: bookingRequest.id,
      professionalId,
      status: "PENDING",
      expiresAt
    }))
  });

  return client.bookingRequest.findUniqueOrThrow({
    where: {
      id: bookingRequest.id
    },
    include: {
      customer: true,
      requestedService: true,
      preferredProfessional: true,
      offers: {
        include: {
          professional: true
        },
        orderBy: {
          createdAt: "asc"
        }
      }
    }
  });
}

async function markBookingRequestUnfulfilled(
  client: Prisma.TransactionClient,
  bookingRequestId: string,
  reason: "rejected" | "expired"
) {
  const bookingRequest = await client.bookingRequest.findUnique({
    where: {
      id: bookingRequestId
    },
    include: {
      customer: true,
      requestedService: true
    }
  });

  if (!bookingRequest || bookingRequest.status !== "OPEN") {
    return null;
  }

  await client.bookingRequest.update({
    where: {
      id: bookingRequest.id
    },
    data: {
      status: "UNFULFILLED"
    }
  });

  await enqueueNotification(client, {
    whatsappNumber: bookingRequest.customer.whatsappNumber,
    customerId: bookingRequest.customerId,
    bookingRequestId: bookingRequest.id,
    kind: "BOOKING_UNFULFILLED",
    body: buildBookingUnfulfilledMessage({
      requestMode: bookingRequest.requestMode,
      startAt: bookingRequest.requestedStartAt,
      reason
    })
  });

  return bookingRequest;
}

export async function createBookingRequest(input: CreateBookingRequestInput) {
  return prisma.$transaction((tx) => createBookingRequestRecord(tx, input));
}

export async function processExpiredOffers(now = new Date()) {
  return prisma.$transaction(async (tx) => {
    const expiredOffers = await tx.dispatchOffer.findMany({
      where: {
        status: "PENDING",
        expiresAt: {
          lte: now
        }
      }
    });

    if (expiredOffers.length === 0) {
      return {
        expiredOffers: 0,
        unfulfilledRequests: 0
      };
    }

    const offerIds = expiredOffers.map((offer) => offer.id);
    const bookingRequestIds = [...new Set(expiredOffers.map((offer) => offer.bookingRequestId))];

    await tx.dispatchOffer.updateMany({
      where: {
        id: {
          in: offerIds
        },
        status: "PENDING"
      },
      data: {
        status: "EXPIRED",
        respondedAt: now
      }
    });

    let unfulfilledRequests = 0;

    for (const bookingRequestId of bookingRequestIds) {
      const remainingPending = await tx.dispatchOffer.count({
        where: {
          bookingRequestId,
          status: "PENDING"
        }
      });

      if (remainingPending === 0) {
        const closed = await markBookingRequestUnfulfilled(tx, bookingRequestId, "expired");

        if (closed) {
          unfulfilledRequests += 1;
        }
      }
    }

    return {
      expiredOffers: offerIds.length,
      unfulfilledRequests
    };
  });
}

export async function rejectOffer(offerId: string, professionalId: string) {
  await processExpiredOffers();

  return prisma.$transaction(async (tx) => {
    const offer = await tx.dispatchOffer.findUnique({
      where: {
        id: offerId
      },
      include: {
        bookingRequest: true
      }
    });

    invariant(offer, 404, "Offer not found");
    invariant(offer.professionalId === professionalId, 403, "Offer does not belong to this professional");
    invariant(offer.status === "PENDING", 409, "Offer is no longer pending");
    invariant(offer.bookingRequest.status === "OPEN", 409, "Booking request is already closed");

    await tx.dispatchOffer.update({
      where: {
        id: offer.id
      },
      data: {
        status: "REJECTED",
        respondedAt: new Date()
      }
    });

    const openOffers = await tx.dispatchOffer.count({
      where: {
        bookingRequestId: offer.bookingRequestId,
        status: "PENDING"
      }
    });

    if (openOffers === 0) {
      await markBookingRequestUnfulfilled(tx, offer.bookingRequestId, "rejected");
    }

    return tx.dispatchOffer.findUniqueOrThrow({
      where: {
        id: offerId
      },
      include: {
        bookingRequest: true
      }
    });
  });
}

export async function acceptOffer(offerId: string, professionalId: string) {
  await processExpiredOffers();

  return prisma
    .$transaction(async (tx) => {
      const offer = await tx.dispatchOffer.findUnique({
        where: {
          id: offerId
        },
        include: {
          professional: {
            include: {
              services: true,
              availabilityRules: true
            }
          },
          bookingRequest: {
            include: {
              customer: true,
              requestedService: true
            }
          }
        }
      });

      invariant(offer, 404, "Offer not found");
      invariant(offer.professionalId === professionalId, 403, "Offer does not belong to this professional");
      invariant(offer.status === "PENDING", 409, "Offer is no longer pending");
      invariant(offer.expiresAt.getTime() > Date.now(), 409, "Offer has expired");
      invariant(offer.bookingRequest.status === "OPEN", 409, "Booking request is no longer open");

      const stillEligible = await assertProfessionalEligibleForClient(
        tx,
        professionalId,
        offer.bookingRequest.requestedServiceCode,
        offer.bookingRequest.requestedStartAt,
        offer.bookingRequest.requestedEndAt
      );

      invariant(stillEligible, 409, "Professional is no longer available for this slot");

      const claimed = await tx.bookingRequest.updateMany({
        where: {
          id: offer.bookingRequestId,
          status: "OPEN"
        },
        data: {
          status: "ASSIGNED",
          assignedProfessionalId: professionalId
        }
      });

      invariant(claimed.count === 1, 409, "Another professional already accepted this request");

      const conflict = await hasAppointmentConflict(
        professionalId,
        offer.bookingRequest.requestedStartAt,
        offer.bookingRequest.requestedEndAt,
        tx
      );

      invariant(!conflict, 409, "This slot has just been booked by another appointment");

      const appointment = await tx.appointment.create({
        data: {
          bookingRequestId: offer.bookingRequestId,
          professionalId,
          customerId: offer.bookingRequest.customerId,
          serviceCode: offer.bookingRequest.requestedServiceCode,
          startAt: offer.bookingRequest.requestedStartAt,
          endAt: offer.bookingRequest.requestedEndAt,
          fixedPriceCents: offer.bookingRequest.requestedService.fixedPriceCents,
          locationAddress: offer.professional.locationAddress
        }
      });

      await tx.dispatchOffer.update({
        where: {
          id: offer.id
        },
        data: {
          status: "ACCEPTED",
          respondedAt: new Date()
        }
      });

      await tx.dispatchOffer.updateMany({
        where: {
          bookingRequestId: offer.bookingRequestId,
          id: {
            not: offer.id
          },
          status: "PENDING"
        },
        data: {
          status: "SUPERSEDED",
          respondedAt: new Date()
        }
      });

      const conversation = await tx.conversation.create({
        data: {
          appointmentId: appointment.id
        }
      });

      await tx.message.create({
        data: {
          conversationId: conversation.id,
          senderType: "SYSTEM",
          senderName: "Sistema",
          channel: "SYSTEM",
          body: `Atendimento confirmado com ${offer.professional.fullName}.`
        }
      });

      await enqueueNotification(tx, {
        whatsappNumber: offer.bookingRequest.customer.whatsappNumber,
        customerId: offer.bookingRequest.customerId,
        bookingRequestId: offer.bookingRequestId,
        appointmentId: appointment.id,
        kind: "APPOINTMENT_CONFIRMED",
        body: buildAppointmentConfirmedMessage({
          professionalName: offer.professional.fullName,
          serviceName: offer.bookingRequest.requestedService.name,
          startAt: appointment.startAt,
          locationAddress: appointment.locationAddress,
          appointmentId: appointment.id
        })
      });

      return tx.appointment.findUniqueOrThrow({
        where: {
          id: appointment.id
        },
        include: {
          professional: true,
          customer: true,
          service: true,
          conversation: {
            include: {
              messages: {
                orderBy: {
                  createdAt: "asc"
                }
              }
            }
          }
        }
      });
    })
    .catch((error) => {
      if (error instanceof AppError) {
        throw error;
      }

      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        throw new AppError(409, "Offer could not be accepted");
      }

      throw error;
    });
}

export async function cancelBookingRequest(requestId: string, whatsappNumber: string) {
  await processExpiredOffers();

  return prisma.$transaction(async (tx) => {
    const bookingRequest = await tx.bookingRequest.findUnique({
      where: {
        id: requestId
      },
      include: {
        customer: true,
        offers: true,
        requestedService: true
      }
    });

    invariant(bookingRequest, 404, "Booking request not found");
    invariant(bookingRequest.customer.whatsappNumber === whatsappNumber, 403, "Forbidden");
    invariant(bookingRequest.status === "OPEN", 409, "Booking request can no longer be cancelled");

    await tx.bookingRequest.update({
      where: {
        id: bookingRequest.id
      },
      data: {
        status: "CANCELLED"
      }
    });

    await tx.dispatchOffer.updateMany({
      where: {
        bookingRequestId: bookingRequest.id,
        status: "PENDING"
      },
      data: {
        status: "SUPERSEDED",
        respondedAt: new Date()
      }
    });

    return tx.bookingRequest.findUniqueOrThrow({
      where: {
        id: bookingRequest.id
      },
      include: {
        customer: true,
        requestedService: true,
        offers: {
          include: {
            professional: true
          },
          orderBy: {
            createdAt: "asc"
          }
        }
      }
    });
  });
}

export async function createRescheduledBookingRequest(
  client: Prisma.TransactionClient,
  input: Omit<CreateBookingRequestInput, "requestMode" | "preferredProfessionalId"> & { preferredProfessionalId: string }
) {
  return createBookingRequestRecord(client, {
    ...input,
    requestMode: "SELECTED_PROFESSIONAL",
    preferredProfessionalId: input.preferredProfessionalId
  });
}
