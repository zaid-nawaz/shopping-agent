import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { type NormalizedProduct } from "../domain/product.js";
import type { ShoppingRequirement } from "../domain/requirements.js";
import type { ShoppingStoreAdapter } from "./store-adapter.js";
import { ProductNormalizationError, normalizeStoreProduct, type StoreId } from "../normalization/product-normalizer.js";

const execFileAsync = promisify(execFile);

export class StoreAdapterError extends Error {
  constructor(readonly storeId: string, readonly code: "EXECUTION_FAILED" | "INVALID_RESPONSE" | "DETAIL_URL_REQUIRED", message: string) {
    super(message);
    this.name = "StoreAdapterError";
  }
}

export interface WebcmdRunner {
  run(command: string, args: string[]): Promise<string>;
}

export class LocalWebcmdRunner implements WebcmdRunner {
  async run(command: string, args: string[]): Promise<string> {
    try {
      const windowsCli = process.platform === "win32"
        ? join(process.env.APPDATA ?? "", "npm", "node_modules", "@agentrhq", "webcmd", "dist", "src", "main.js")
        : undefined;
      const executable = windowsCli ? process.execPath : "webcmd";
      const commandArgs = windowsCli ? [windowsCli, command, ...args] : [command, ...args];
      const { stdout } = await execFileAsync(executable, commandArgs, { windowsHide: true, maxBuffer: 2_000_000 });
      return stdout;
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new StoreAdapterError(command, "EXECUTION_FAILED", `Webcmd ${command} failed: ${detail}`);
    }
  }
}

function buildQuery(requirement: ShoppingRequirement): string {
  return [requirement.brand, requirement.category, requirement.storageMin ? `${requirement.storageMin}GB` : undefined, requirement.ramMin ? `${requirement.ramMin}GB RAM` : undefined, ...requirement.otherConstraints, ...requirement.priorities]
    .filter((value): value is string => Boolean(value)).join(" ");
}

abstract class WebcmdShoppingAdapter implements ShoppingStoreAdapter {
  protected abstract readonly command: "amazon" | "flipkart";
  abstract readonly storeId: string;

  constructor(private readonly runner: WebcmdRunner = new LocalWebcmdRunner()) {}

  async searchProducts(requirement: ShoppingRequirement, query = buildQuery(requirement)): Promise<NormalizedProduct[]> {
    const args = ["search", query, "--limit", "20", "-f", "json"];
    if (requirement.budgetMax !== undefined) args.push("--max-price", String(requirement.budgetMax));
    const raw = await this.runner.run(this.command, args);
    let parsed: unknown;
    try { parsed = JSON.parse(raw); }
    catch { throw new StoreAdapterError(this.storeId, "INVALID_RESPONSE", "Webcmd search did not return JSON."); }
    const rows = z.array(z.unknown()).safeParse(parsed);
    if (!rows.success) throw new StoreAdapterError(this.storeId, "INVALID_RESPONSE", "Webcmd search returned a non-array response.");
    try { return rows.data.map((row) => normalizeStoreProduct(this.storeId as StoreId, row)); }
    catch (error) {
      const detail = error instanceof ProductNormalizationError ? error.message : String(error);
      throw new StoreAdapterError(this.storeId, "INVALID_RESPONSE", `Webcmd search returned invalid product data: ${detail}`);
    }
  }

  async getProductDetails(product: Pick<NormalizedProduct, "productId" | "url">): Promise<NormalizedProduct> {
    if (this.command === "flipkart" && !product.url.includes("flipkart.com/")) {
      throw new StoreAdapterError(this.storeId, "DETAIL_URL_REQUIRED", "Flipkart details require the product URL returned by its search command.");
    }
    const input = this.command === "flipkart" ? product.url : product.productId;
    const raw = await this.runner.run(this.command, ["product", input, "-f", "json"]);
    let parsed: unknown;
    try { parsed = JSON.parse(raw); }
    catch { throw new StoreAdapterError(this.storeId, "INVALID_RESPONSE", "Webcmd product details did not return JSON."); }
    const rows = z.array(z.unknown()).length(1).safeParse(parsed);
    if (!rows.success) throw new StoreAdapterError(this.storeId, "INVALID_RESPONSE", "Webcmd product details returned an invalid row count.");
    try { return normalizeStoreProduct(this.storeId as StoreId, rows.data[0]); }
    catch (error) {
      const detail = error instanceof ProductNormalizationError ? error.message : String(error);
      throw new StoreAdapterError(this.storeId, "INVALID_RESPONSE", `Webcmd product details returned invalid product data: ${detail}`);
    }
  }
}

export class AmazonAdapter extends WebcmdShoppingAdapter {
  readonly storeId = "amazon";
  protected readonly command = "amazon" as const;
}

export class FlipkartAdapter extends WebcmdShoppingAdapter {
  readonly storeId = "flipkart";
  protected readonly command = "flipkart" as const;
}
