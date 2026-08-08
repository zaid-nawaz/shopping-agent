import type { NormalizedProduct } from "../domain/product.js";
import type { StoreAdapter } from "../stores/store-adapter.js";

export type PurchaseState = "idle" | "selected" | "cart_ready" | "approval_required" | "approved";
export interface ApprovalGate { requestApproval(product: NormalizedProduct): Promise<boolean> }

/** No final-purchase operation exists in V1. Approval is an explicit future gate. */
export class PurchaseWorkflow {
  private state: PurchaseState = "idle";
  constructor(private readonly approvalGate: ApprovalGate) {}

  async prepareCart(adapter: StoreAdapter, product: NormalizedProduct): Promise<void> {
    this.state = "selected";
    await adapter.openProduct(product);
    await adapter.addToCart(product);
    this.state = "cart_ready";
  }
  async requestApproval(product: NormalizedProduct): Promise<boolean> {
    this.state = "approval_required";
    const approved = await this.approvalGate.requestApproval(product);
    if (approved) this.state = "approved";
    return approved;
  }
  getState(): PurchaseState { return this.state; }
}
