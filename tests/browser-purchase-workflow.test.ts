import { describe, expect, it } from "vitest";
import { BrowserPurchaseWorkflow } from "../src/purchase/browser-purchase-workflow.js";
import type { BrowserPurchaseDriver } from "../src/purchase/browser-purchase-workflow.js";

const product = { productId: "A1", title: "Phone", source: "amazon", url: "https://www.amazon.in/dp/A1" };
const transaction = { product, store: "amazon", productPrice: 68999, quantity: 1, shippingCost: 0, total: 68999, delivery: "by 11 Aug", seller: "Store" };

describe("BrowserPurchaseWorkflow", () => {
  it("stops final action when checkout changes after approval", async () => {
    let current = transaction; let finalCalled = false;
    const driver: BrowserPurchaseDriver = { prepareCheckout: async () => transaction, readCheckout: async () => current, placeFinalOrder: async () => { finalCalled = true; return { confirmationId: "ORDER1" }; } };
    const workflow = new BrowserPurchaseWorkflow(driver); const approval = await workflow.prepare(product as never);
    workflow.approve(approval.id, transaction); current = { ...transaction, total: 69999 };
    await expect(workflow.finalize(approval.id)).rejects.toThrow("prior approval is invalid");
    expect(finalCalled).toBe(false);
  });
});
