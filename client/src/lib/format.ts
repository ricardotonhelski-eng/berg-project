import type { OrderStatus } from "../types/api";

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "medium",
  timeStyle: "short",
});

const shortDateFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
});

const orderStatusLabels: Record<OrderStatus, string> = {
  PENDING: "Aguardando resposta",
  ACCEPTED: "Aceito",
  REJECTED: "Recusado",
  CANCELLED: "Cancelado",
  IN_PROGRESS: "Em andamento",
  COMPLETED: "Concluído",
  DISPUTED: "Em disputa",
  REFUNDED: "Reembolsado",
};

export function formatCurrency(cents: number): string {
  return currencyFormatter.format(cents / 100);
}

export function formatDateTime(value: string): string {
  return dateTimeFormatter.format(new Date(value));
}

export function formatShortDate(value: string): string {
  return shortDateFormatter.format(new Date(value));
}

export function getOrderStatusLabel(status: OrderStatus): string {
  return orderStatusLabels[status];
}

export function getErrorMessage(error: unknown, fallback = "Algo saiu do trilho."): string {
  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}

