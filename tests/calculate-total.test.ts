import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateTotal,
  type CartLine,
} from "../src/shared/calculateTotal.ts";

describe("calculateTotal", () => {
  it("calculates total with tax and discount", () => {
    const lines: CartLine[] = [
      { productId: "p1", unitPrice: 100, quantity: 2 },
      { productId: "p2", unitPrice: 50, quantity: 1 },
    ];

    const total = calculateTotal(lines, 0.2, 10);

    assert.equal(total, 270);
  });

  it("does not mutate input lines", () => {
    const lines: CartLine[] = [
      { productId: "p1", unitPrice: 100, quantity: 2 },
    ];

    const originalLines = structuredClone(lines);

    calculateTotal(lines, 0.2, 10);

    assert.deepEqual(lines, originalLines);
  });

  it("returns the same result for the same input", () => {
    const lines: CartLine[] = [
      { productId: "p1", unitPrice: 100, quantity: 2 },
    ];

    const firstResult = calculateTotal(lines, 0.2, 10);
    const secondResult = calculateTotal(lines, 0.2, 10);

    assert.equal(firstResult, secondResult);
  });
});