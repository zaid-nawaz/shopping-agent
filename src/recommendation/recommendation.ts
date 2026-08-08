import type { NormalizedProduct } from "../domain/product.js";
import type { ShoppingRequirement } from "../domain/requirements.js";

export interface Recommendation { product: NormalizedProduct; score: number; reasons: string[] }

export function recommend(products: NormalizedProduct[], requirement: ShoppingRequirement): Recommendation[] {
  return products.map((product) => {
    const reasons: string[] = [];
    let score = 0;
    if (requirement.budgetMax !== undefined && product.price !== undefined && product.price <= requirement.budgetMax) { score += 40; reasons.push("within budget"); }
    if (requirement.storageMin !== undefined && product.storageGB !== undefined && product.storageGB >= requirement.storageMin) { score += 25; reasons.push("meets storage requirement"); }
    if (requirement.ramMin !== undefined && product.ramGB !== undefined && product.ramGB >= requirement.ramMin) { score += 15; reasons.push("meets RAM requirement"); }
    if (product.rating !== undefined) score += product.rating;
    return { product, score, reasons };
  }).sort((a, b) => b.score - a.score);
}
