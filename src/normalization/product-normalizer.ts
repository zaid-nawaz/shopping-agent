import { NormalizedProductSchema, type NormalizedProduct } from "../domain/product.js";

export type StoreId = "amazon" | "flipkart";

export class ProductNormalizationError extends Error {
  constructor(readonly source: StoreId, message: string) {
    super(message);
    this.name = "ProductNormalizationError";
  }
}

type RawRecord = Record<string, unknown>;

const asText = (value: unknown): string | undefined => typeof value === "string" && value.trim() ? value.trim() : undefined;
const firstText = (raw: RawRecord, keys: string[]) => keys.map((key) => asText(raw[key])).find(Boolean);

/** Parses numbers like 70000, "₹70,000", "1,95,650 Ratings", and "4.5 out of 5". */
export function parseNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = asText(value)?.replace(/,/g, "");
  const match = text?.match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : undefined;
}

export function parseStorageGB(value: unknown): number | undefined {
  const text = asText(value);
  if (!text) return parseNumber(value);
  const plus = text.match(/\b\d+\s*GB\s*\+\s*(\d+)\s*GB\b/i);
  const labelled = text.match(/\b(\d+)\s*GB\s*(?:storage|rom|internal|capacity)\b/i);
  const generic = text.match(/\b(\d+)\s*GB\b/i);
  return Number(plus?.[1] ?? labelled?.[1] ?? generic?.[1]) || undefined;
}

function currency(value: unknown, price: unknown): string | undefined {
  const supplied = asText(value);
  if (supplied) return supplied.toUpperCase();
  return /₹|\bINR\b/i.test(String(price ?? "")) ? "INR" : undefined;
}

function inferredBrand(title: string, explicit?: string): string | undefined {
  return explicit ?? title.split(/\s+/)[0];
}

function inferredColor(title: string, explicit?: string): string | undefined {
  if (explicit) return explicit;
  const knownColor = "black|white|blue|red|green|grey|gray|navy|pink|beige|brown|purple|yellow|orange|silver|gold";
  return title.match(new RegExp(`\\b(${knownColor})\\b`, "i"))?.[1]
    ?? title.match(/\(([^,()]+),\s*\d+\s*GB/i)?.[1]?.trim()
    ?? title.match(/;\s*([^;]+)$/)?.[1]?.trim();
}

/** Removes variant markers to give comparison a stable model candidate, not a display title. */
function inferredModel(title: string, brand?: string, storageGB?: number, color?: string): string | undefined {
  let model = title;
  if (brand) model = model.replace(new RegExp(`^${brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+`, "i"), "");
  if (storageGB) model = model.replace(new RegExp(`\\b${storageGB}\\s*GB(?:\\s*(?:storage|rom|internal|capacity))?\\b`, "ig"), "");
  if (color) model = model.replace(new RegExp(color.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), "");
  return model.replace(/[()|;,]/g, " ").replace(/\s+/g, " ").trim() || undefined;
}

function normalize(raw: RawRecord, source: StoreId, fields: { id: string[]; title: string[]; price: string[]; storage: string[] }): NormalizedProduct {
  const productId = firstText(raw, fields.id);
  const title = firstText(raw, fields.title);
  const priceRaw = fields.price.map((key) => raw[key]).find((value) => value !== undefined && value !== null);
  const productUrl = firstText(raw, ["product_url", "url", "productUrl", "link"]);
  if (!productId || !title || !productUrl) throw new ProductNormalizationError(source, "Required product id, title, or URL is missing.");
  const price = parseNumber(priceRaw);
  const storageRaw = fields.storage.map((key) => raw[key]).find((value) => value !== undefined && value !== null) ?? title;
  const storageGB = parseStorageGB(storageRaw);
  const ramGB = parseStorageGB(firstText(raw, ["ram_gb", "ramGB", "ram"]));
  const brand = inferredBrand(title, firstText(raw, ["brand", "manufacturer"]));
  const color = inferredColor(title, firstText(raw, ["color", "colour"]));
  return NormalizedProductSchema.parse({
    productId,
    title,
    brand,
    model: firstText(raw, ["model"]) ?? inferredModel(title, brand, storageGB, color),
    storageGB,
    ramGB,
    color,
    price,
    currency: currency(raw.currency, priceRaw),
    delivery: firstText(raw, ["delivery", "delivery_date", "deliveryDate"]),
    seller: firstText(raw, ["seller", "sold_by", "soldBy"]),
    rating: parseNumber(raw.rating),
    reviews: parseNumber(raw.reviews ?? raw.review_count ?? raw.reviewCount),
    url: productUrl,
    source,
  });
}

export function normalizeAmazonProduct(raw: RawRecord): NormalizedProduct {
  return normalize(raw, "amazon", {
    id: ["product_id", "asin", "productId"], title: ["title", "name"],
    price: ["price", "sellingPrice", "selling_price"], storage: ["storage_gb", "storage", "capacity"],
  });
}

export function normalizeFlipkartProduct(raw: RawRecord): NormalizedProduct {
  return normalize(raw, "flipkart", {
    id: ["product_id", "pid", "productId", "id"], title: ["title", "name"],
    price: ["price", "sellingPrice", "selling_price"], storage: ["storage_gb", "storage", "capacity"],
  });
}

export function normalizeStoreProduct(source: StoreId, raw: unknown): NormalizedProduct {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new ProductNormalizationError(source, "Adapter row is not an object.");
  return source === "amazon" ? normalizeAmazonProduct(raw as RawRecord) : normalizeFlipkartProduct(raw as RawRecord);
}
