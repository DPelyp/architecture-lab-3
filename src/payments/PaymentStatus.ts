import { mapStripeStatus } from "./internal/mapStripeStatus.ts";

export type PaymentStatus = "paid" | "processing" | "failed";

export function mapPaymentStatus(state: string): PaymentStatus {
  return mapStripeStatus(state);
}