import { describe, expect, it } from "vitest";
import { groupComparableProducts } from "../src/comparison/product-comparison.js";
import { RecommendationEngine } from "../src/recommendation/recommendation-engine.js";

const product = (id: string, source: string, price: number, rating?: number) => ({ productId: id, title: "Apple iPhone 16 (Black, 256 GB)", brand: "Apple", model: "iPhone 16", storageGB: 256, color: "Black", price, currency: "INR", rating, url: `https://${source}.example/${id}`, source });
const requirement = { category: "smartphone", budgetMax: 70000, storageMin: 256, currency: "INR", priorities: ["camera", "battery"], otherConstraints: [] };

describe("RecommendationEngine", () => {
  it("keeps over-budget listings out of primary recommendations", () => {
    const groups = groupComparableProducts([product("A", "amazon", 68999, 4.2), product("F", "flipkart", 67499, 4.5), product("X", "amazon", 75000, 5)]);
    const result = new RecommendationEngine().recommend(requirement, groups);
    expect(result.status).toBe("ok");
    expect(result.bestOverall?.listing.product.price).toBeLessThanOrEqual(70000);
    expect(result.cheapest?.listing.product.source).toBe("flipkart");
    expect(result.explanation.join(" ")).toContain("No verified camera specification");
  });
  it("reports no match rather than recommending a constraint violation", () => {
    const result = new RecommendationEngine().recommend(requirement, groupComparableProducts([product("X", "amazon", 75000, 5)]));
    expect(result).toMatchObject({ status: "no_match" });
  });
});
