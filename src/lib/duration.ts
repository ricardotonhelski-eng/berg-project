import { AppError } from "./errors.js";

const unitToMs: Record<string, number> = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

export function parseDurationToMs(value: string): number {
  const match = /^(\d+)([smhd])$/.exec(value.trim());

  if (!match) {
    throw new AppError(500, `Unsupported duration format: ${value}`);
  }

  const amount = Number(match[1]);
  const unit = match[2] as keyof typeof unitToMs;
  const unitMs = unitToMs[unit];

  if (unitMs === undefined) {
    throw new AppError(500, `Unsupported duration unit: ${unit}`);
  }

  return amount * unitMs;
}
