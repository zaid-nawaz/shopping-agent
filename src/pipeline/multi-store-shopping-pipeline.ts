import { groupComparableProducts, type ProductOfferGroup } from "../comparison/product-comparison.js";
import type { NormalizedProduct } from "../domain/product.js";
import type { ShoppingRequirement } from "../domain/requirements.js";
import { SearchPlanner, type StoreSearchPlan } from "../planning/search-planner.js";
import type { ShoppingStoreAdapter } from "../stores/store-adapter.js";

export interface StoreSearchFailure {
  storeId: string;
  message: string;
}

export interface MultiStoreSearchResult {
  plans: StoreSearchPlan[];
  rawResults: Record<string, NormalizedProduct[]>;
  failures: StoreSearchFailure[];
  groups: ProductOfferGroup[];
}

export class MultiStoreSearchError extends Error {
  constructor(readonly code: "NO_STORES" | "ALL_STORES_FAILED" | "NO_RESULTS", message: string, readonly failures: StoreSearchFailure[] = []) {
    super(message);
    this.name = "MultiStoreSearchError";
  }
}

export class MultiStoreShoppingPipeline {
  constructor(
    private readonly stores: ShoppingStoreAdapter[],
    private readonly planner = new SearchPlanner(),
  ) {}

  async search(requirement: ShoppingRequirement): Promise<MultiStoreSearchResult> {
    if (!this.stores.length) throw new MultiStoreSearchError("NO_STORES", "No shopping stores are configured.");
    const plans = this.planner.plan(requirement, this.stores.map((store) => store.storeId));
    const settled = await Promise.allSettled(this.stores.map((store, index) => store.searchProducts(requirement, plans[index].query)));
    const rawResults: Record<string, NormalizedProduct[]> = {};
    const failures: StoreSearchFailure[] = [];
    settled.forEach((result, index) => {
      const storeId = this.stores[index].storeId;
      if (result.status === "fulfilled") rawResults[storeId] = result.value;
      else failures.push({ storeId, message: result.reason instanceof Error ? result.reason.message : String(result.reason) });
    });
    if (failures.length === this.stores.length) {
      throw new MultiStoreSearchError("ALL_STORES_FAILED", "Every configured store search failed.", failures);
    }
    const products = Object.values(rawResults).flat();
    if (!products.length) throw new MultiStoreSearchError("NO_RESULTS", "Store searches completed but returned no products.", failures);
    return { plans, rawResults, failures, groups: groupComparableProducts(products) };
  }
}
