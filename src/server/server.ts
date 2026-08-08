import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ShoppingAgentService } from "../orchestrator/shopping-agent-service.js";
import { PurchaseSessionService } from "../purchase/purchase-session-service.js";
import { WebcmdBrowserPurchaseDriver } from "../purchase/webcmd-browser-purchase-driver.js";
import { NormalizedProductSchema } from "../domain/product.js";

const root = join(fileURLToPath(new URL("../..", import.meta.url)), "public");
const json = (response: ServerResponse, status: number, body: unknown) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(body)); };
async function bodyOf(request: IncomingMessage): Promise<string> { const chunks: Buffer[] = []; for await (const chunk of request) chunks.push(Buffer.from(chunk)); return Buffer.concat(chunks).toString("utf8"); }

export function createShoppingServer(service: ShoppingAgentService, purchases = new PurchaseSessionService()) {
  return createServer(async (request, response) => {
    try {
      if (request.method === "POST" && request.url === "/api/search") {
        const input = JSON.parse(await bodyOf(request));
        if (typeof input.request !== "string" || !input.request.trim()) return json(response, 400, { error: "request must be a non-empty string" });
        return json(response, 200, await service.search(input.request));
      }
      if (request.method === "POST" && request.url === "/api/product/open") {
        const input = JSON.parse(await bodyOf(request));
        const product = NormalizedProductSchema.parse(input.product);
        if (product.source !== "amazon" && product.source !== "flipkart") return json(response, 400, { error: "Only Amazon and Flipkart product pages can be opened." });
        return json(response, 200, await new WebcmdBrowserPurchaseDriver(product.source, `product-view-${Date.now()}`).openProduct(product));
      }
      if (request.method === "POST" && request.url === "/api/product/buy-now") {
        const input = JSON.parse(await bodyOf(request));
        const product = NormalizedProductSchema.parse(input.product);
        if (product.source !== "amazon" && product.source !== "flipkart") return json(response, 400, { error: "Only Amazon and Flipkart listings support Buy Now." });
        return json(response, 200, await new WebcmdBrowserPurchaseDriver(product.source, `billing-${Date.now()}`).beginBilling(product));
      }
      if (request.method === "POST" && request.url === "/api/purchase/prepare") {
        const input = JSON.parse(await bodyOf(request)); return json(response, 200, await purchases.begin(input.product, Number(input.quantity ?? 1)));
      }
      const action = request.url?.match(/^\/api\/purchase\/([^/]+)\/(approve|cancel|finalize)$/);
      if (request.method === "POST" && action) {
        const [, id, operation] = action;
        if (operation === "approve") return json(response, 200, await purchases.approve(id));
        if (operation === "cancel") return json(response, 200, purchases.cancel(id));
        // Deliberately not called by the UI: it re-checks checkout and only then invokes a final order control.
        return json(response, 200, await purchases.finalize(id));
      }
      const asset = request.url === "/" ? "index.html" : request.url?.replace(/^\//, "") ?? "";
      if (!/^(index\.html|app\.js|styles\.css)$/.test(asset)) return json(response, 404, { error: "not found" });
      const content = await readFile(join(root, asset));
      response.writeHead(200, { "content-type": asset.endsWith(".js") ? "text/javascript" : asset.endsWith(".css") ? "text/css" : "text/html" });
      response.end(content);
    } catch (error) { json(response, 500, { error: error instanceof Error ? error.message : "Unexpected server error" }); }
  });
}
