import { NormalizedProductSchema, type NormalizedProduct } from "../domain/product.js";
import { BrowserPurchaseWorkflow } from "./browser-purchase-workflow.js";
import type { PurchaseApproval } from "./purchase-approval.js";
import { WebcmdBrowserPurchaseDriver } from "./webcmd-browser-purchase-driver.js";

interface Session { workflow: BrowserPurchaseWorkflow; driver: WebcmdBrowserPurchaseDriver; approval: PurchaseApproval }
export class PurchaseSessionService {
  private readonly sessions = new Map<string, Session>();
  async begin(rawProduct: unknown, quantity = 1): Promise<PurchaseApproval> {
    const product = NormalizedProductSchema.parse(rawProduct);
    if (product.source !== "amazon" && product.source !== "flipkart") throw new Error("Purchase workflow supports Amazon and Flipkart listings only.");
    const driver = new WebcmdBrowserPurchaseDriver(product.source);
    const workflow = new BrowserPurchaseWorkflow(driver);
    const approval = await workflow.prepare(product, quantity);
    this.sessions.set(approval.id, { workflow, driver, approval });
    return approval;
  }
  async approve(id: string): Promise<PurchaseApproval> {
    const session = this.get(id);
    session.approval = session.workflow.approve(id, await session.driver.readCheckout());
    return session.approval;
  }
  cancel(id: string): PurchaseApproval { const session = this.get(id); session.approval = session.workflow.cancel(id); return session.approval; }
  async finalize(id: string): Promise<{ confirmationId: string }> { return this.get(id).workflow.finalize(id); }
  private get(id: string): Session { const session = this.sessions.get(id); if (!session) throw new Error("Purchase session was not found or has expired."); return session; }
}
