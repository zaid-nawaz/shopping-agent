import { spawn } from "node:child_process";
import { join } from "node:path";
import type { NormalizedProduct } from "../domain/product.js";
import type { BrowserPurchaseDriver } from "./browser-purchase-workflow.js";
import type { PurchaseTransaction } from "./purchase-approval.js";

export class PurchaseBrowserError extends Error { constructor(readonly code: "SECURITY_CHALLENGE" | "UNAVAILABLE" | "CHECKOUT_CHANGED" | "BROWSER_FAILURE", message: string) { super(message); this.name = "PurchaseBrowserError"; } }

/** Webcmd-backed browser driver. Browser programs only interact with user-visible controls. */
export class WebcmdBrowserPurchaseDriver implements BrowserPurchaseDriver {
  private expectedProduct?: NormalizedProduct;
  private expectedQuantity = 1;
  constructor(private readonly store: "amazon" | "flipkart", private readonly session = `purchase-${Date.now()}`) {}
  private async run(program: string): Promise<unknown> {
    const cli = process.platform === "win32" ? join(process.env.APPDATA ?? "", "npm", "node_modules", "@agentrhq", "webcmd", "dist", "src", "main.js") : undefined;
    const child = spawn(cli ? process.execPath : "webcmd", cli ? [cli, "browser", this.session, "run", "--stdin", "--no-snapshot-diff"] : ["browser", this.session, "run", "--stdin", "--no-snapshot-diff"], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    child.stdin.end(program);
    const [stdout, stderr] = await Promise.all([new Promise<string>((resolve) => { let out = ""; child.stdout.on("data", (data) => out += data); child.stdout.on("end", () => resolve(out)); }), new Promise<string>((resolve) => { let out = ""; child.stderr.on("data", (data) => out += data); child.stderr.on("end", () => resolve(out)); })]);
    const exitCode = await new Promise<number | null>((resolve) => child.on("close", resolve));
    if (exitCode !== 0) throw new PurchaseBrowserError("BROWSER_FAILURE", stderr || stdout || "Webcmd browser command failed.");
    const parsed = JSON.parse(stdout) as { result?: unknown };
    return parsed.result;
  }
  /** Opens a listing in Webcmd's managed Chromium browser without modifying the store state. */
  async openProduct(product: Pick<NormalizedProduct, "url">): Promise<{ title: string; url: string }> {
    const result = await this.run(`
      await page.goto(${JSON.stringify(product.url)}, { waitUntil: 'domcontentloaded', timeout: 15000 });
      return { title: await page.title(), url: page.url() };
    `) as { title?: string; url?: string };
    if (!result.url) throw new PurchaseBrowserError("BROWSER_FAILURE", "Webcmd Chromium did not return a product page URL.");
    return { title: result.title ?? "Product page", url: result.url };
  }
  /** Opens a product in Webcmd Chromium and uses the visible Buy Now control. Stops before payment or order submission. */
  async beginBilling(product: Pick<NormalizedProduct, "url">): Promise<{ title: string; url: string; signInRequired: boolean }> {
    const result = await this.run(`
      await page.goto(${JSON.stringify(product.url)}, { waitUntil: 'domcontentloaded', timeout: 15000 });
      const initialText = await page.locator('body').innerText();
      if (/captcha|robot check|enter the characters|verify you are human/i.test(initialText)) return { blocked: 'SECURITY_CHALLENGE' };
      const buyByRole = page.getByRole('button', { name: /buy now/i });
      const buyByText = page.getByText(/buy now/i, { exact: true });
      // Amazon exposes the submitted Buy Now input after variants are selected;
      // Flipkart exposes a visible text control. Both forms were observed live.
      const amazonBuyNow = page.locator('input[name="submit.buy-now"]:visible');
      let buy;
      if (await buyByRole.count() === 1 && await buyByRole.isVisible()) buy = buyByRole;
      else if (await amazonBuyNow.count() === 1 && await amazonBuyNow.isVisible()) buy = amazonBuyNow;
      else if (await buyByText.count() === 1 && await buyByText.isVisible()) buy = buyByText;
      if (!buy) return { blocked: 'UNAVAILABLE', detail: 'No unique Buy Now control was found. The product may require a variant selection or be unavailable.' };
      const initialUrl = page.url();
      const transition = page.waitForURL((nextUrl) => nextUrl.toString() !== initialUrl, { timeout: 10000 }).then(() => true).catch(() => false);
      await buy.click({ timeout: 5000 });
      if (!await transition) return { blocked: 'UNAVAILABLE', detail: 'Buy Now did not open billing. Select a required variant on the product page and try again.' };
      await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => undefined);
      const text = await page.locator('body').innerText();
      if (/captcha|robot check|enter the characters|verify you are human/i.test(text)) return { blocked: 'SECURITY_CHALLENGE' };
      const currentUrl = page.url().toLowerCase();
      return { title: await page.title(), url: currentUrl, signInRequired: /sign[ -]?in|log[ -]?in/i.test(text) || currentUrl.includes('/signin') || currentUrl.includes('/login') };
    `) as { blocked?: string; detail?: string; title?: string; url?: string; signInRequired?: boolean };
    if (result.blocked) throw new PurchaseBrowserError(result.blocked as "SECURITY_CHALLENGE" | "UNAVAILABLE", result.detail ?? result.blocked);
    if (!result.url) throw new PurchaseBrowserError("BROWSER_FAILURE", "Webcmd Chromium did not reach the billing flow.");
    return { title: result.title ?? "Billing", url: result.url, signInRequired: Boolean(result.signInRequired) };
  }
  async prepareCheckout(product: NormalizedProduct, quantity: number): Promise<PurchaseTransaction> {
    this.expectedProduct = product; this.expectedQuantity = quantity;
    const url = JSON.stringify(product.url); const store = JSON.stringify(this.store); const productId = JSON.stringify(product.productId); const title = JSON.stringify(product.title);
    const result = await this.run(`
      // Retail pages keep analytics and recommendation requests open long after
      // the product controls are ready. DOM-ready is sufficient for this flow.
      await page.goto(${url}, { waitUntil: 'domcontentloaded', timeout: 15000 });
      const body = await page.locator('body').innerText();
      if (/captcha|robot check|enter the characters|verify you are human/i.test(body)) return { blocked: 'SECURITY_CHALLENGE' };
      // Amazon exposes a semantic button, while Flipkart currently exposes this
      // control as a clickable text element. Try both observed, user-visible forms.
      const addByRole = page.getByRole('button', { name: /add to cart/i });
      const addByText = page.getByText(/add to cart/i, { exact: true });
      const add = await addByRole.count() === 1 ? addByRole : await addByText.count() === 1 ? addByText : undefined;
      if (!add) return { blocked: 'UNAVAILABLE', detail: 'No unique Add to Cart control was found. The product may require a variant selection or be unavailable.' };
      await add.click({ timeout: 5000 });
      const cartUrl = ${store} === 'amazon' ? 'https://www.amazon.in/gp/cart/view.html' : 'https://www.flipkart.com/viewcart';
      await page.goto(cartUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
      const cartText = await page.locator('body').innerText();
      if (/captcha|robot check|enter the characters|verify you are human/i.test(cartText)) return { blocked: 'SECURITY_CHALLENGE' };
      if (!cartText.toLowerCase().includes(${title}.toLowerCase())) return { blocked: 'UNAVAILABLE', detail: 'The selected product was not confirmed in the cart after Add to Cart.' };
      const checkoutByRole = page.getByRole('button', { name: /proceed to buy|checkout/i });
      const checkoutByText = page.getByText(/proceed to buy|checkout/i, { exact: true });
      const checkout = await checkoutByRole.count() === 1 ? checkoutByRole : await checkoutByText.count() === 1 ? checkoutByText : undefined;
      if (!checkout) return { blocked: 'UNAVAILABLE', detail: 'No unique checkout control was found.' };
      await checkout.click({ timeout: 5000 });
      await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => undefined);
      const text = await page.locator('body').innerText();
      return { productId: ${productId}, title: ${title}, store: ${store}, text, url: page.url() };
    `);
    return this.transactionFromResult(result, product, quantity);
  }
  async readCheckout(): Promise<PurchaseTransaction> {
    const result = await this.run(`return { store: ${JSON.stringify(this.store)}, text: await page.locator('body').innerText(), url: page.url() };`);
    if (!this.expectedProduct) throw new PurchaseBrowserError("CHECKOUT_CHANGED", "No prepared product is associated with this browser session.");
    return this.transactionFromResult(result, this.expectedProduct, this.expectedQuantity);
  }
  async placeFinalOrder(): Promise<{ confirmationId: string }> {
    const result = await this.run(`
      const body = await page.locator('body').innerText();
      if (/captcha|otp|one[- ]time password|verification code|verify you are human/i.test(body)) return { blocked: 'SECURITY_CHALLENGE' };
      const button = page.getByRole('button', { name: /place your order|place order/i });
      if (await button.count() !== 1) return { blocked: 'UNAVAILABLE', detail: 'Final order control is not uniquely available.' };
      await button.click(); await page.waitForLoadState('domcontentloaded');
      const confirmationText = await page.locator('body').innerText();
      const order = confirmationText.match(/order\s*(?:number|#)\s*[:#]?\s*([A-Z0-9-]+)/i)?.[1];
      return { confirmationId: /order placed|thank you.*order/i.test(confirmationText) && order ? order : '' };
    `) as { blocked?: string; detail?: string; confirmationId?: string };
    if (result.blocked) throw new PurchaseBrowserError(result.blocked as "SECURITY_CHALLENGE" | "UNAVAILABLE", result.detail ?? result.blocked);
    if (!result.confirmationId) throw new PurchaseBrowserError("BROWSER_FAILURE", "Website did not visibly confirm an order; purchase success is unknown.");
    return { confirmationId: result.confirmationId };
  }
  private transactionFromResult(result: unknown, product?: NormalizedProduct, quantity?: number): PurchaseTransaction {
    const data = result as { blocked?: string; detail?: string; text?: string; store?: string; productId?: string; title?: string };
    if (data.blocked) throw new PurchaseBrowserError(data.blocked as "SECURITY_CHALLENGE" | "UNAVAILABLE", data.detail ?? data.blocked);
    const amounts = [...(data.text ?? "").matchAll(/₹\s*([\d,]+)/g)].map((match) => Number(match[1].replace(/,/g, "")));
    if (!amounts.length || !data.text) throw new PurchaseBrowserError("CHECKOUT_CHANGED", "Checkout totals were not visible; approval cannot be created.");
    const productPrice = amounts[0]; const total = amounts.at(-1) ?? productPrice; const shippingCost = Math.max(0, total - productPrice * (quantity ?? 1));
    return { product: { productId: product?.productId ?? data.productId ?? "", title: product?.title ?? data.title ?? "", url: product?.url ?? "", source: product?.source ?? data.store ?? this.store }, store: data.store ?? this.store, productPrice, quantity: quantity ?? 1, shippingCost, total, delivery: data.text.match(/delivery[^\n]*\n?([^\n]+)/i)?.[1]?.trim(), seller: data.text.match(/sold by\s*\n?([^\n]+)/i)?.[1]?.trim() };
  }
}
