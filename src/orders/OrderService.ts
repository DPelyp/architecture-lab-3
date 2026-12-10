import { database } from "../database.ts";
import type { CartLine } from "../shared/calculateTotal.ts";
import { PaymentsService } from "../payments/PaymentsService.ts";
import { InventoryService } from "../inventory/InventoryService.ts";

export class OrderService {
  private readonly payments: PaymentsService;
  private readonly inventory: InventoryService;

  constructor(
    payments = new PaymentsService(),
    inventory = new InventoryService(),
  ) {
    this.payments = payments;
    this.inventory = inventory;
  }

  async placeOrder(
    orderId: string,
    lines: CartLine[],
    total: number,
    paymentToken: string,
    currency: string,
  ) {
    // Резервування товарів через Inventory
    this.inventory.reserve(lines);

    // Створення замовлення
    database.orders.set(orderId, {
      id: orderId,
      status: "created",
      total,
    });

    // Оплата через Payments
    const paymentStatus = await this.payments.processPayment({
      orderId,
      paymentToken,
      amount: total,
      currency,
    });

    // Оновлення стану замовлення
    const order = database.orders.get(orderId)!;

    order.paymentStatus = paymentStatus;
    order.status =
      paymentStatus === "paid" ? "confirmed" : "payment_pending";

    return { ...order };
  }
}