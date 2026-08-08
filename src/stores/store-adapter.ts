import type { ShoppingRequirement } from "../domain/requirements.js";
import type { NormalizedProduct } from "../domain/product.js";

/** Contract for future deterministic Webcmd-backed store adapters. */
export interface StoreAdapter {
  readonly storeId: string;
  search(requirement: ShoppingRequirement): Promise<NormalizedProduct[]>;
  openProduct(product: NormalizedProduct): Promise<void>;
  addToCart(product: NormalizedProduct): Promise<void>;
}

/** Read-only capability used by the shopping orchestrator in this phase. */
export interface ShoppingStoreAdapter {
  readonly storeId: string;
  searchProducts(requirement: ShoppingRequirement, query?: string): Promise<NormalizedProduct[]>;
  getProductDetails(product: Pick<NormalizedProduct, "productId" | "url">): Promise<NormalizedProduct>;
}
