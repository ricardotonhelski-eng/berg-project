import { describe, expect, it } from "vitest";

import { assertOrderTransition } from "../src/lib/order-state.js";

describe("assertOrderTransition", () => {
  it("allows a provider to accept a pending order", () => {
    expect(() => assertOrderTransition("PENDING", "ACCEPTED")).not.toThrow();
  });

  it("rejects invalid backward transitions", () => {
    expect(() => assertOrderTransition("COMPLETED", "ACCEPTED")).toThrowError(
      "Cannot change order status from COMPLETED to ACCEPTED",
    );
  });
});

