import type { ShoppingRequirement } from "../domain/requirements.js";

export interface StoreSearchPlan {
  storeId: string;
  query: string;
  budgetMax?: number;
}

/** Builds a query only from explicit requirement fields; no category-specific guesses. */
export class SearchPlanner {
  plan(requirement: ShoppingRequirement, storeIds: string[]): StoreSearchPlan[] {
    const query = [
      requirement.brand,
      requirement.category,
      requirement.storageMin ? `${requirement.storageMin}GB` : undefined,
      requirement.ramMin ? `${requirement.ramMin}GB RAM` : undefined,
      ...requirement.otherConstraints,
      ...requirement.priorities,
    ].filter((value): value is string => Boolean(value)).join(" ");

    return storeIds.map((storeId) => ({ storeId, query, budgetMax: requirement.budgetMax }));
  }
}
