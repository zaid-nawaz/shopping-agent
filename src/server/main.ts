import { MultiStoreShoppingPipeline } from "../pipeline/multi-store-shopping-pipeline.js";
import { ShoppingAgentService } from "../orchestrator/shopping-agent-service.js";
import { AmazonAdapter, FlipkartAdapter } from "../stores/webcmd-shopping-adapters.js";
import { createShoppingServer } from "./server.js";

const port = Number(process.env.PORT ?? 3000);
createShoppingServer(new ShoppingAgentService(new MultiStoreShoppingPipeline([new AmazonAdapter(), new FlipkartAdapter()])))
  .listen(port, () => console.log(`Shopping Agent available at http://localhost:${port}`));
