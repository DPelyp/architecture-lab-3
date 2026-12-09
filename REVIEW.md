# Architecture Review

## Мета

Проаналізувати початкову архітектуру checkout backend, визначити порушення принципів системного дизайну та спрогнозувати, як вони вплинуть на майбутні зміни.

Аналіз виконано до початку рефакторингу.

---

## 1. Checkout залежить від Stripe implementation details

**Principles:** Information Hiding, Low Coupling, Design for Change

**Evidence:**

`src/checkout/CheckoutController.ts`

```typescript
import type { StripePayload } from "../payments/internal/StripeClient.ts";
```

Checkout самостійно формує Stripe-specific payload і передає його в Orders.

**Practical risk / Prediction:**

Якщо система перейде на іншого платіжного провайдера або зміниться формат запиту Stripe, доведеться змінювати Checkout. Контролер знає деталі реалізації Payments, які не повинні бути частиною його відповідальності.

**Fix direction:**

Створити публічний provider-neutral контракт Payments. Формування запиту конкретного провайдера перенести всередину Payments.

**Actual impact:**

TODO — заповнити після рефакторингу.

---

## 2. Orders напряму керує залишками товарів

**Principles:** Ownership, High Cohesion, Explicit Contracts

**Evidence:**

`src/orders/OrderService.ts`

```typescript
const row = database.stock.get(line.productId);

if (!row || row.available < line.quantity) {
  throw new Error(`Insufficient stock for ${line.productId}`);
}

database.stock.set(line.productId, {
  productId: line.productId,
  available: row.available - line.quantity,
});
```

Orders самостійно читає та змінює дані складських залишків.

**Practical risk / Prediction:**

Якщо зміняться правила резервування товарів або структура складського сховища, доведеться змінювати Orders. Крім того, інші модулі можуть обходити перевірки Inventory та записувати некоректні залишки.

**Fix direction:**

Передати управління залишками модулю Inventory. Надати публічну операцію `reserve`, яка самостійно перевіряє доступність товарів і захищає інваріант `available >= 0`.

**Actual impact:**

TODO — заповнити після рефакторингу.

---

## 3. Payments залежить від внутрішньої реалізації Orders

**Principles:** Dependency Direction, Ownership, Low Coupling

**Evidence:**

`src/payments/internal/StripeClient.ts`

```typescript
import { markOrderPaid } from "../../orders/internal/orderMutations.ts";
```

StripeClient напряму викликає внутрішню функцію Orders та змінює стан замовлення.

**Practical risk / Prediction:**

Payments залежить від внутрішньої структури Orders. Зміна механізму оновлення замовлень може вимагати змін у StripeClient. Також утворюється циклічна залежність: Orders → Payments → Orders.

**Fix direction:**

Прибрати залежність Payments від `orders/internal`. Payments повинен повертати результат обробки платежу через власний контракт, а рішення щодо стану замовлення має залишатися в Orders.

**Actual impact:**

TODO — заповнити після рефакторингу.

---

## 4. Логіка розрахунку total має побічні ефекти

**Principles:** Local Reasoning, Explicit Contracts, High Cohesion

**Evidence:**

`src/shared/calculateTotal.ts`

```typescript
export function calculateTotal(lines: CartLine[]): number {
  // ...

  line.lineTotal = line.unitPrice * line.quantity;

  // ...

  const discounted = subtotal *
    (1 - runtimeConfig.discountPercent / 100);

  const total = Number(
    (discounted * (1 + runtimeConfig.taxRate)).toFixed(2)
  );

  auditLog.push(`total_calculated:${total}`);
  return total;
}
```

Функція читає глобальну конфігурацію, змінює вхідні об'єкти та записує результат у глобальний audit log.

**Practical risk / Prediction:**

Результат залежить не лише від аргументів функції, а й від зовнішньої конфігурації. Виклик також змінює передані дані та глобальний стан. Це ускладнює тестування, повторне використання та прогнозування поведінки функції.

**Fix direction:**

Передавати tax і discount явно через аргументи. Не змінювати вхідні cart lines. Винести audit logging за межі функції розрахунку.

**Actual impact:**

TODO — заповнити після рефакторингу.

---

## 5. Provider-specific mapping дублюється в кількох модулях

**Principles:** High Cohesion, Low Coupling, Information Hiding

**Evidence:**

- `src/orders/mapPaymentStatus.ts`
- `src/reports/mapPaymentStatus.ts`
- `src/notifications/mapPaymentStatus.ts`

Усі три файли містять однакову логіку перетворення Stripe status:

```typescript
if (response.state === "succeeded") return "paid";
if (response.state === "requires_action") return "pending";
return "failed";
```

Кожен із цих модулів також залежить від Stripe-specific типу `StripeResponse`.

**Practical risk / Prediction:**

Якщо зміниться логіка обробки статусів або з'явиться новий платіжний провайдер, доведеться синхронно змінювати кілька модулів. Це створює ризик різної інтерпретації одного й того самого результату платежу.

**Fix direction:**

Перенести нормалізацію статусів у Payments. Кожен provider adapter повинен перетворювати власні статуси на єдиний внутрішній системний контракт.

**Actual impact:**

TODO — заповнити після рефакторингу.

---

## 6. Невідомий статус платежу автоматично вважається failed

**Principles:** Explicit Contracts, Design for Change, Information Hiding

**Evidence:**

`src/orders/mapPaymentStatus.ts`

```typescript
return "failed";
```

Будь-який статус, який не є `succeeded` або `requires_action`, автоматично перетворюється на `failed`.

**Practical risk / Prediction:**

Якщо провайдер додасть новий статус, система може помилково вважати платіж невдалим. Це особливо небезпечно, якщо платіж фактично ще обробляється або очікує додаткової дії.

**Fix direction:**

Визначити явну безпечну поведінку для невідомих статусів. Додати окремий нормалізований статус `processing` та unit tests для `paid`, `processing`, `failed` і невідомого статусу.

**Actual impact:**

TODO — заповнити після рефакторингу.

---

## Загальний висновок

Початкова реалізація має проблеми з розподілом відповідальності між модулями. Checkout та Orders знають деталі платіжного провайдера, Orders напряму керує складськими залишками, а Payments залежить від внутрішньої реалізації Orders.

Додатково дублюється логіка нормалізації платіжних статусів, а функція розрахунку total має неявні залежності та побічні ефекти.

Очікується, що після рефакторингу зміни, пов'язані з платіжним провайдером, будуть локалізовані в Payments, складські правила належатимуть Inventory, а розрахунок total стане детермінованим і незалежним від глобального стану.

Фактичний вплив змін буде зафіксовано в `Actual impact` після завершення відповідних етапів рефакторингу.