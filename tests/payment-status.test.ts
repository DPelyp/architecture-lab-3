import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { mapStripeStatus } from "../src/payments/internal/mapStripeStatus.ts";

describe("mapStripeStatus", () => {
  it("maps succeeded to paid", () => {
    assert.equal(mapStripeStatus("succeeded"), "paid");
  });

  it("maps requires_action to processing", () => {
    assert.equal(mapStripeStatus("requires_action"), "processing");
  });

  it("maps declined to failed", () => {
    assert.equal(mapStripeStatus("declined"), "failed");
  });

  it("throws an error for unknown status", () => {
    assert.throws(
      () => mapStripeStatus("unknown"),
      /Unknown payment status/,
    );
  });
});