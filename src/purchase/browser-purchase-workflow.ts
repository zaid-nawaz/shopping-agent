import type { NormalizedProduct } from "../domain/product.js";
import { PurchaseApprovalService, type PurchaseApproval, type PurchaseTransaction } from "./purchase-approval.js";

export interface BrowserPurchaseDriver {
  prepareCheckout(product: NormalizedProduct, quantity: number): Promise<PurchaseTransaction>;
  readCheckout(): Promise<PurchaseTransaction>;
  /** Must only click the final order control after approval has been re-checked. */
  placeFinalOrder(): Promise<{ confirmationId: string }>;
}

export class BrowserPurchaseWorkflow {
  constructor(private readonly driver: BrowserPurchaseDriver, private readonly approvals = new PurchaseApprovalService()) {}
  async prepare(product: NormalizedProduct, quantity = 1): Promise<PurchaseApproval> {
    const transaction = await this.driver.prepareCheckout(product, quantity);
    return this.approvals.create(transaction);
  }
  approve(approvalId: string, transaction: PurchaseTransaction): PurchaseApproval { return this.approvals.approve(approvalId, transaction); }
  cancel(approvalId: string): PurchaseApproval { return this.approvals.reject(approvalId); }
  async finalize(approvalId: string): Promise<{ confirmationId: string }> {
    const current = await this.driver.readCheckout();
    const approval = this.approvals.get(approvalId);
    this.approvals.assertCurrent(approval, current); // Re-check exact checkout values before any final action.
    const result = await this.driver.placeFinalOrder();
    this.approvals.complete(approvalId, current);
    return result;
  }
}
