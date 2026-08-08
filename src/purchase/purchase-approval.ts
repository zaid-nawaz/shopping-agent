import { createHash, randomUUID } from "node:crypto";
import type { NormalizedProduct } from "../domain/product.js";

export type ApprovalStatus = "pending" | "approved" | "rejected" | "invalidated" | "expired" | "completed";
export interface PurchaseTransaction {
  product: Pick<NormalizedProduct, "productId" | "title" | "url" | "source">;
  store: string;
  productPrice: number;
  quantity: number;
  shippingCost: number;
  total: number;
  delivery?: string;
  seller?: string;
}
export interface PurchaseApproval {
  id: string;
  transaction: PurchaseTransaction;
  fingerprint: string;
  status: ApprovalStatus;
  exactAction: "Place final order";
  expiresAt: string;
}
export class PurchaseApprovalError extends Error {
  constructor(readonly code: "NOT_FOUND" | "NOT_APPROVED" | "EXPIRED" | "TRANSACTION_CHANGED" | "REJECTED", message: string) { super(message); this.name = "PurchaseApprovalError"; }
}

export function transactionFingerprint(transaction: PurchaseTransaction): string {
  const value = JSON.stringify({ productId: transaction.product.productId, store: transaction.store, productPrice: transaction.productPrice, quantity: transaction.quantity, shippingCost: transaction.shippingCost, total: transaction.total, delivery: transaction.delivery ?? null, seller: transaction.seller ?? null });
  return createHash("sha256").update(value).digest("hex");
}

export class PurchaseApprovalService {
  private readonly approvals = new Map<string, PurchaseApproval>();
  create(transaction: PurchaseTransaction, ttlMs = 10 * 60_000): PurchaseApproval {
    if (transaction.quantity < 1 || transaction.productPrice < 0 || transaction.shippingCost < 0 || transaction.total < 0) throw new Error("Purchase transaction contains invalid amounts.");
    const approval: PurchaseApproval = { id: randomUUID(), transaction, fingerprint: transactionFingerprint(transaction), status: "pending", exactAction: "Place final order", expiresAt: new Date(Date.now() + ttlMs).toISOString() };
    this.approvals.set(approval.id, approval);
    return approval;
  }
  get(id: string): PurchaseApproval { const approval = this.approvals.get(id); if (!approval) throw new PurchaseApprovalError("NOT_FOUND", "Purchase approval was not found."); return approval; }
  approve(id: string, transaction: PurchaseTransaction): PurchaseApproval {
    const approval = this.get(id); this.assertFingerprint(approval, transaction);
    if (approval.status === "rejected") throw new PurchaseApprovalError("REJECTED", "Purchase approval was rejected.");
    approval.status = "approved"; return approval;
  }
  reject(id: string): PurchaseApproval { const approval = this.get(id); approval.status = "rejected"; return approval; }
  assertCurrent(approval: PurchaseApproval, transaction: PurchaseTransaction): void {
    this.assertFingerprint(approval, transaction);
    if (approval.status !== "approved") throw new PurchaseApprovalError("NOT_APPROVED", "A matching human approval is required before the final order action.");
  }
  private assertFingerprint(approval: PurchaseApproval, transaction: PurchaseTransaction): void {
    if (new Date(approval.expiresAt).getTime() < Date.now()) { approval.status = "expired"; throw new PurchaseApprovalError("EXPIRED", "Purchase approval expired; obtain a new approval."); }
    if (transactionFingerprint(transaction) !== approval.fingerprint) { approval.status = "invalidated"; throw new PurchaseApprovalError("TRANSACTION_CHANGED", "Checkout changed; the prior approval is invalid."); }
  }
  complete(id: string, transaction: PurchaseTransaction): PurchaseApproval { const approval = this.get(id); this.assertCurrent(approval, transaction); approval.status = "completed"; return approval; }
}
