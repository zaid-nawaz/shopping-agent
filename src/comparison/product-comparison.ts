import type { NormalizedProduct } from "../domain/product.js";

export interface StoreListing {
  storeId: string;
  product: NormalizedProduct;
}

export interface CanonicalProduct {
  canonicalId: string;
  brand?: string;
  model: string;
  storageGB?: number;
  ramGB?: number;
  color?: string;
}

export interface ProductOfferGroup {
  key: string;
  canonicalProduct: CanonicalProduct;
  listings: StoreListing[];
  /** Compatibility alias for callers that only need the normalized products. */
  offers: NormalizedProduct[];
  cheapestStore?: string;
  cheapestPrice?: number;
  priceDifference?: number;
  availableStores: string[];
}

const clean = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();

function comparisonModel(product: NormalizedProduct): string {
  let model = product.model ?? product.title;
  if (product.brand) model = model.replace(new RegExp(`^${product.brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+`, "i"), "");
  if (product.storageGB) model = model.replace(new RegExp(`\\b${product.storageGB}\\s*gb(?:\\s*(?:storage|rom|internal|capacity))?\\b`, "ig"), "");
  if (product.ramGB) model = model.replace(new RegExp(`\\b${product.ramGB}\\s*gb\\s*ram\\b`, "ig"), "");
  if (product.color) model = model.replace(new RegExp(product.color.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), "");
  return clean(model);
}

function identity(product: NormalizedProduct): CanonicalProduct {
  const model = comparisonModel(product);
  // A missing color is not assumed equal to another variant. It remains store/item-specific.
  const color = product.color ? clean(product.color) : undefined;
  const safeColor = color ?? `${product.source}:${product.productId}`;
  const canonicalId = [clean(product.brand ?? "unknown"), model, product.storageGB ?? "unknown", product.ramGB ?? "unknown", safeColor].join("|");
  return { canonicalId, brand: product.brand, model, storageGB: product.storageGB, ramGB: product.ramGB, color: product.color };
}

/**
 * Conservative product grouping. A listing is comparable only when model, storage,
 * RAM (where present), and color are all identical; distinct variants never merge.
 */
export function groupComparableProducts(products: NormalizedProduct[]): ProductOfferGroup[] {
  const grouped = new Map<string, { canonicalProduct: CanonicalProduct; listings: StoreListing[] }>();
  for (const product of products) {
    const canonicalProduct = identity(product);
    const current = grouped.get(canonicalProduct.canonicalId) ?? { canonicalProduct, listings: [] };
    current.listings.push({ storeId: product.source, product });
    grouped.set(canonicalProduct.canonicalId, current);
  }
  return [...grouped.values()].map(({ canonicalProduct, listings }) => {
    const priced = listings.filter((listing) => listing.product.price !== undefined)
      .sort((a, b) => (a.product.price ?? Infinity) - (b.product.price ?? Infinity));
    const cheapestPrice = priced[0]?.product.price;
    const highestPrice = priced.at(-1)?.product.price;
    return {
      key: canonicalProduct.canonicalId,
      canonicalProduct,
      listings,
      offers: listings.map((listing) => listing.product),
      cheapestStore: priced[0]?.storeId,
      cheapestPrice,
      priceDifference: cheapestPrice !== undefined && highestPrice !== undefined ? highestPrice - cheapestPrice : undefined,
      availableStores: [...new Set(listings.map((listing) => listing.storeId))],
    };
  });
}
