import { StripeClient } from "./internal/StripeClient.ts";
import {
  mapPaymentStatus,
  type PaymentStatus,
} from "./PaymentStatus.ts";

export type PaymentRequest = {
  paymentToken: string;
  amount: number;
  currency: string;
  orderId: string;
};

export class PaymentsService {
  private readonly stripe: StripeClient;

  constructor(stripe = new StripeClient()) {
    this.stripe = stripe;
  }

  async processPayment(
    request: PaymentRequest,
  ): Promise<PaymentStatus> {
    const payload = {
      id: request.paymentToken,
      amount: Math.round(request.amount * 100),
      currency: request.currency,
      metadata: {
        orderId: request.orderId,
      },
    };

    const response = await this.stripe.createCharge(payload);

    return mapPaymentStatus(response.state);
  }
}