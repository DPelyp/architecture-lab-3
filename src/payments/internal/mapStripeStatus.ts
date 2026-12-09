import type { PaymentStatus } from "../PaymentStatus.ts";

export function mapStripeStatus(state: string): PaymentStatus {
  switch (state) {
    case "succeeded":
      return "paid";

    case "requires_action":
      return "processing";

    case "declined":
      return "failed";

    default:
      throw new Error(`Unknown payment status: ${state}`);
  }
}