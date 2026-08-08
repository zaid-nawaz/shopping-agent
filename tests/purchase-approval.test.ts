import { describe, expect, it } from "vitest";
import { PurchaseApprovalError, PurchaseApprovalService } from "../src/purchase/purchase-approval.js";

const transaction = {
  product: { productId: "B0TEST0001", title: "Phone 256GB", url: "https://www.amazon.in/dp/B0TEST0001", source: "amazon" },
  store: "amazon", productPrice: 68999, quantity: 1, shippingCost: 0, total: 68999, delivery: "by 11 Aug", seller: "Example Seller",
};

describe("PurchaseApprovalService", () => {
  it("requires matching explicit approval before finalization", () => {
    const approvals = new PurchaseApprovalService(); const approval = approvals.create(transaction);
    expect(() => approvals.assertCurrent(approval, transaction)).toThrow(PurchaseApprovalError);
    approvals.approve(approval.id, transaction);
    expect(() => approvals.assertCurrent(approval, transaction)).not.toThrow();
  });
  it("invalidates approval if transaction amounts or important details change", () => {
    const approvals = new PurchaseApprovalService(); const approval = approvals.create(transaction); approvals.approve(approval.id, transaction);
    expect(() => approvals.assertCurrent(approval, { ...transaction, total: 69999 })).toThrow("prior approval is invalid");
    expect(approval.status).toBe("invalidated");
  });
  it("invalidates approval if product, store, quantity, shipping, delivery, or seller changes", () => {
    const fields = [
      { ...transaction, store: "flipkart" }, { ...transaction, quantity: 2 }, { ...transaction, shippingCost: 99, total: 69098 },
      { ...transaction, delivery: "by 12 Aug" }, { ...transaction, seller: "Other Seller" },
      { ...transaction, product: { ...transaction.product, productId: "OTHER" } },
    ];
    for (const changed of fields) {
      const approvals = new PurchaseApprovalService(); const approval = approvals.create(transaction); approvals.approve(approval.id, transaction);
      expect(() => approvals.assertCurrent(approval, changed)).toThrow(PurchaseApprovalError);
    }
  });
  it("rejects and expires approvals safely", () => {
    const approvals = new PurchaseApprovalService(); const rejected = approvals.create(transaction); approvals.reject(rejected.id);
    expect(() => approvals.approve(rejected.id, transaction)).toThrow("rejected");
    const expired = approvals.create(transaction, -1);
    expect(() => approvals.approve(expired.id, transaction)).toThrow("expired");
  });
});
