import { describe, expect, it } from "vitest";
import { MultiStoreSearchError, MultiStoreShoppingPipeline } from "../src/pipeline/multi-store-shopping-pipeline.js";
import type { ShoppingStoreAdapter } from "../src/stores/store-adapter.js";
import type { NormalizedProduct } from "../src/domain/product.js";

const requirement = { category: "smartphone", budgetMax: 70000, storageMin: 256, currency: "INR", priorities: [], otherConstraints: [] };
const listing: NormalizedProduct = { productId: "A1", title: "Apple iPhone 16 (Black, 256 GB)", brand: "Apple", model: "iPhone 16", storageGB: 256, color: "Black", price: 68999, currency: "INR", url: "https://www.amazon.in/dp/A1", source: "amazon" };

function store(storeId: string, behavior: () => Promise<NormalizedProduct[]>): ShoppingStoreAdapter {
  return { storeId, searchProducts: behavior, getProductDetails: async () => listing };
}

describe("MultiStoreShoppingPipeline", () => {
  it("continues when one store fails and reports that failure", async () => {
    const pipeline = new MultiStoreShoppingPipeline([
      store("amazon", async () => { throw new Error("timeout"); }),
      store("flipkart", async () => [{ ...listing, source: "flipkart", productId: "F1", price: 67499, url: "https://www.flipkart.com/p/test?pid=F1" }]),
    ]);
    const result = await pipeline.search(requirement);
    expect(result.failures).toEqual([{ storeId: "amazon", message: "timeout" }]);
    expect(result.rawResults.flipkart).toHaveLength(1);
  });

  it("fails meaningfully only when every store fails", async () => {
    const pipeline = new MultiStoreShoppingPipeline([
      store("amazon", async () => { throw new Error("unavailable"); }),
      store("flipkart", async () => { throw new Error("malformed output"); }),
    ]);
    await expect(pipeline.search(requirement)).rejects.toMatchObject({ code: "ALL_STORES_FAILED" });
  });
});
