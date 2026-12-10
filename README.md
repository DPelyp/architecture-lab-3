# Architecture Review

## Мета

Проаналізувати початкову архітектуру checkout backend, визначити порушення принципів системного дизайну та спрогнозувати, як вони вплинуть на майбутні зміни.

Аналіз виконано до початку рефакторингу. Після кожного етапу змін фіксується фактичний вплив на архітектуру.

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
  let subtotal = 0;

  for (const line of lines) {
    line.lineTotal = line.unitPrice * line.quantity;
    subtotal += line.lineTotal;
  }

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

Усі три файли містили однакову логіку перетворення Stripe status:

```typescript
if (response.state === "succeeded") return "paid";
if (response.state === "requires_action") return "pending";
return "failed";
```

Кожен із цих модулів також залежав від Stripe-specific типу `StripeResponse`.

**Practical risk / Prediction:**

Якщо зміниться логіка обробки статусів або з'явиться новий платіжний провайдер, доведеться синхронно змінювати кілька модулів. Це створює ризик різної інтерпретації одного й того самого результату платежу.

**Fix direction:**

Перенести нормалізацію статусів у Payments. Кожен provider adapter повинен перетворювати власні статуси на єдиний внутрішній системний контракт.

**Actual impact:**

Логіку нормалізації статусів централізовано в модулі Payments. Створено `PaymentStatus.ts` як публічний контракт і `mapStripeStatus.ts` як внутрішню реалізацію. Дублікати mapping у Orders, Reports і Notifications видалено. Тепер зміна правил перетворення статусів Stripe виконується в одному місці. Додано чотири unit-тести для перевірки статусів.

---

## 6. Невідомий статус платежу автоматично вважається failed

**Principles:** Explicit Contracts, Design for Change, Information Hiding

**Evidence:**

`src/orders/mapPaymentStatus.ts`

```typescript
return "failed";
```

Будь-який статус, який не є `succeeded` або `requires_action`, автоматично перетворювався на `failed`.

**Practical risk / Prediction:**

Якщо провайдер додасть новий статус, система може помилково вважати платіж невдалим. Це особливо небезпечно, якщо платіж фактично ще обробляється або очікує додаткової дії.

**Fix direction:**

Визначити явну безпечну поведінку для невідомих статусів. Додати окремий нормалізований статус `processing` та unit tests для `paid`, `processing`, `failed` і невідомого статусу.

**Actual impact:**

Додано статус `processing` для платежів, що перебувають в обробці. Невідомий статус тепер викликає явну помилку замість автоматичного перетворення на `failed`. Це рішення перевіряється окремим unit-тестом. Поведінку наявних сценаріїв `paid` і `failed` збережено. Усі сім тестів проходять.

---

## Загальний висновок

Початкова реалізація мала проблеми з розподілом відповідальності між модулями. Checkout та Orders знали деталі платіжного провайдера, Orders напряму керував складськими залишками, а Payments залежав від внутрішньої реалізації Orders.

Додатково дублювалася логіка нормалізації платіжних статусів, а функція розрахунку total мала неявні залежності та побічні ефекти.

На поточному етапі виконано централізацію нормалізації платіжних статусів у Payments, додано статус `processing` та визначено безпечну поведінку для невідомих статусів. Дублювання mapping усунуто, додано чотири unit-тести. Усі сім тестів проходять.

Наступні етапи рефакторингу мають забезпечити незалежність Payments від конкретного провайдера, передати управління складськими залишками Inventory та зробити розрахунок total детермінованим.

Фактичний вплив наступних змін буде зафіксовано в цьому документі після їх реалізації.