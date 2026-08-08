import type { MultiStoreSearchResult } from "../pipeline/multi-store-shopping-pipeline.js";
import { RuleBasedRequirementParser } from "../parsing/requirement-parser.js";
import { RecommendationEngine, type RecommendationResult } from "../recommendation/recommendation-engine.js";

export interface ShoppingSearch { search(requirement: ReturnType<RuleBasedRequirementParser["parse"]>): Promise<MultiStoreSearchResult> }
export interface ShoppingAgentResponse { requirements: ReturnType<RuleBasedRequirementParser["parse"]>; search: MultiStoreSearchResult; recommendation: RecommendationResult }

export class ShoppingAgentService {
  constructor(
    private readonly searchPipeline: ShoppingSearch,
    private readonly parser = new RuleBasedRequirementParser(),
    private readonly recommender = new RecommendationEngine(),
  ) {}

  async search(request: string): Promise<ShoppingAgentResponse> {
    const requirements = this.parser.parse(request);
    const search = await this.searchPipeline.search(requirements);
    return { requirements, search, recommendation: this.recommender.recommend(requirements, search.groups) };
  }
}
