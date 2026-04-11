import { describe, expect, it } from "vitest";

import { calculateMarketplaceAmounts } from "../src/lib/pricing.js";

describe("calculateMarketplaceAmounts", () => {
  it("applies the default 10% commission", () => {
    const result = calculateMarketplaceAmounts(10_000, 10);

    expect(result.commissionCents).toBe(1_000);
    expect(result.providerNetCents).toBe(9_000);
  });

  it("rounds commission to the nearest cent", () => {
    const result = calculateMarketplaceAmounts(9_999, 10);

    expect(result.commissionCents).toBe(1_000);
    expect(result.providerNetCents).toBe(8_999);
  });
});

