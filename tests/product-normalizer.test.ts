import { describe, expect, it } from "vitest";
import { parseNumber, parseStorageGB, normalizeAmazonProduct, normalizeFlipkartProduct } from "../src/normalization/product-normalizer.js";
import { groupComparableProducts } from "../src/comparison/product-comparison.js";

describe("store normalization", () => {
  it("parses price, reviews, and storage formats without inventing fields", () => {
    expect(parseNumber("₹70,000")).toBe(70000);
    expect(parseNumber("1,95,650 Ratings")).toBe(195650);
    expect(parseStorageGB("256 GB Storage")).toBe(256);
    expect(parseStorageGB("8GB+256GB")).toBe(256);
    expect(parseStorageGB("unknown")).toBeUndefined();
  });

  it("maps Amazon and Flipkart field conventions into one product model", () => {
    const amazon = normalizeAmazonProduct({
      asin: "B0TEST0001", title: "Apple iPhone 16 (Black, 256 GB)", price: "₹68,999",
      rating: "4.6 out of 5", review_count: "1,200", product_url: "https://www.amazon.in/dp/B0TEST0001",
    });
    const flipkart = normalizeFlipkartProduct({
      pid: "MOBTEST001", name: "Apple iPhone 16 256GB Black", sellingPrice: "₹67,499",
      capacity: "256GB", color: "Black", reviews: "1,100", productUrl: "https://www.flipkart.com/p/test?pid=MOBTEST001",
    });
    expect(amazon).toMatchObject({ source: "amazon", price: 68999, storageGB: 256, color: "Black", rating: 4.6, reviews: 1200 });
    expect(flipkart).toMatchObject({ source: "flipkart", price: 67499, storageGB: 256, color: "Black", reviews: 1100 });
  });

  it("leaves unavailable optional fields undefined", () => {
    const product = normalizeAmazonProduct({ asin: "B0TEST0002", title: "Example Phone", product_url: "https://www.amazon.in/dp/B0TEST0002" });
    expect(product.price).toBeUndefined();
    expect(product.storageGB).toBeUndefined();
    expect(product.delivery).toBeUndefined();
  });

  it("normalizes non-electronics catalog items without phone-only assumptions", () => {
    const shoes = normalizeFlipkartProduct({ pid: "SHOETEST01", name: "Nike Pegasus Running Shoes Blue", sellingPrice: "₹5,999", productUrl: "https://www.flipkart.com/p/test?pid=SHOETEST01" });
    expect(shoes).toMatchObject({ title: "Nike Pegasus Running Shoes Blue", brand: "Nike", color: "Blue", price: 5999 });
    expect(shoes.storageGB).toBeUndefined();
  });

  it("rejects malformed rows with no stable product identity", () => {
    expect(() => normalizeFlipkartProduct({ name: "Unknown", productUrl: "https://www.flipkart.com/p/test" }))
      .toThrow("Required product id");
  });
});

describe("variant-aware product grouping", () => {
  const amazon = normalizeAmazonProduct({ asin: "B0TEST0003", title: "Apple iPhone 16 (Black, 256 GB)", price: "₹68,999", product_url: "https://www.amazon.in/dp/B0TEST0003" });
  const flipkart = normalizeFlipkartProduct({ pid: "MOBTEST003", name: "Apple iPhone 16 256GB Black", sellingPrice: "₹67,499", capacity: "256GB", color: "Black", productUrl: "https://www.flipkart.com/p/test?pid=MOBTEST003" });

  it("groups equivalent product variants and calculates price comparison", () => {
    const [group] = groupComparableProducts([amazon, flipkart]);
    expect(group.listings).toHaveLength(2);
    expect(group.cheapestStore).toBe("flipkart");
    expect(group.priceDifference).toBe(1500);
  });

  it("does not group different storage, colors, or models", () => {
    const storage = { ...flipkart, productId: "MOBTEST004", storageGB: 128, title: "Apple iPhone 16 128GB Black" };
    const color = { ...flipkart, productId: "MOBTEST005", color: "White", title: "Apple iPhone 16 256GB White" };
    const model = { ...flipkart, productId: "MOBTEST006", model: "iPhone 16 Plus", title: "Apple iPhone 16 Plus 256GB Black" };
    expect(groupComparableProducts([amazon, storage])).toHaveLength(2);
    expect(groupComparableProducts([amazon, color])).toHaveLength(2);
    expect(groupComparableProducts([amazon, model])).toHaveLength(2);
  });
});
