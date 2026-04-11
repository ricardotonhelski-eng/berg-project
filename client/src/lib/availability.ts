import type { AvailabilitySlot } from "../types/api";

export const weekdayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sab"] as const;

export function minutesToClock(minutes: number): string {
  const hours = Math.floor(minutes / 60)
    .toString()
    .padStart(2, "0");
  const mins = (minutes % 60).toString().padStart(2, "0");

  return `${hours}:${mins}`;
}

export function describeAvailability(slot: AvailabilitySlot): string {
  return `${weekdayLabels[slot.dayOfWeek]} • ${minutesToClock(slot.startMinutes)} às ${minutesToClock(slot.endMinutes)}`;
}

export function toDateTimeLocalValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function getSuggestedDateTime(slots: AvailabilitySlot[]): string {
  const activeSlots = slots.filter((slot) => slot.active);
  const now = new Date();

  for (let dayOffset = 0; dayOffset < 21; dayOffset += 1) {
    const candidateDay = new Date(now);
    candidateDay.setHours(0, 0, 0, 0);
    candidateDay.setDate(candidateDay.getDate() + dayOffset);

    for (const slot of activeSlots) {
      if (candidateDay.getDay() !== slot.dayOfWeek) {
        continue;
      }

      const candidate = new Date(candidateDay);
      candidate.setHours(Math.floor(slot.startMinutes / 60), slot.startMinutes % 60, 0, 0);

      if (candidate.getTime() > now.getTime() + 15 * 60_000) {
        return toDateTimeLocalValue(candidate);
      }
    }
  }

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);

  return toDateTimeLocalValue(tomorrow);
}

