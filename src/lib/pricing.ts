import { env } from "../config/env.js";
import { AppError } from "./errors.js";

export interface MarketplaceAmounts {
  servicePriceCents: number;
  commissionPercent: number;
  commissionCents: number;
  providerNetCents: number;
}

export function calculateMarketplaceAmounts(
  servicePriceCents: number,
  commissionPercent = env.PLATFORM_COMMISSION_PERCENT,
): MarketplaceAmounts {
  if (!Number.isInteger(servicePriceCents) || servicePriceCents <= 0) {
    throw new AppError(400, "Service price must be a positive amount in cents");
  }

  if (commissionPercent < 0 || commissionPercent > 100) {
    throw new AppError(500, "Commission percent must be between 0 and 100");
  }

  const commissionCents = Math.round(servicePriceCents * (commissionPercent / 100));
  const providerNetCents = servicePriceCents - commissionCents;

  return {
    servicePriceCents,
    commissionPercent,
    commissionCents,
    providerNetCents,
  };
}

