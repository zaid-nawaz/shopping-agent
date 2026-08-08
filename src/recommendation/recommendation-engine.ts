import type { ProductOfferGroup, StoreListing } from "../comparison/product-comparison.js";
import type { ShoppingRequirement } from "../domain/requirements.js";

export interface RecommendedListing { group: ProductOfferGroup; listing: StoreListing; score: number; reasons: string[] }
export interface RecommendationResult {
  status: "ok" | "no_match";
  bestOverall?: RecommendedListing;
  cheapest?: RecommendedListing;
  fastestDelivery?: RecommendedListing;
  bestRated?: RecommendedListing;
  explanation: string[];
}

function eligibleListings(group: ProductOfferGroup, requirement: ShoppingRequirement): StoreListing[] {
  if (requirement.brand && group.canonicalProduct.brand?.toLowerCase() !== requirement.brand.toLowerCase()) return [];
  if (requirement.storageMin !== undefined && (group.canonicalProduct.storageGB === undefined || group.canonicalProduct.storageGB < requirement.storageMin)) return [];
  if (requirement.ramMin !== undefined && (group.canonicalProduct.ramGB === undefined || group.canonicalProduct.ramGB < requirement.ramMin)) return [];
  return group.listings.filter(({ product }) => requirement.budgetMax === undefined || (product.price !== undefined && product.price <= requirement.budgetMax));
}

function deliveryRank(delivery?: string): number | undefined {
  if (!delivery) return undefined;
  if (/today/i.test(delivery)) return 0;
  if (/tomorrow/i.test(delivery)) return 1;
  const match = delivery.match(/\b(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i);
  if (!match) return undefined;
  const month = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(match[2].toLowerCase());
  return month * 31 + Number(match[1]) + 2;
}

function reasonsFor(group: ProductOfferGroup, listing: StoreListing, requirement: ShoppingRequirement): string[] {
  const reasons: string[] = [];
  if (requirement.budgetMax !== undefined && listing.product.price !== undefined) reasons.push(`Within the ₹${requirement.budgetMax.toLocaleString("en-IN")} budget`);
  if (requirement.storageMin !== undefined && group.canonicalProduct.storageGB !== undefined) reasons.push(`Meets the ${requirement.storageMin}GB storage requirement`);
  if (listing.product.rating !== undefined) reasons.push(`Rated ${listing.product.rating.toFixed(1)}/5${listing.product.reviews !== undefined ? ` from ${listing.product.reviews.toLocaleString("en-IN")} reviews` : ""}`);
  for (const preference of requirement.priorities) reasons.push(`No verified ${preference} specification was returned by the stores, so it was not assumed in the ranking`);
  return reasons;
}

export class RecommendationEngine {
  recommend(requirement: ShoppingRequirement, groups: ProductOfferGroup[]): RecommendationResult {
    const candidates = groups.flatMap((group) => eligibleListings(group, requirement).map((listing) => ({ group, listing })));
    if (!candidates.length) return {
      status: "no_match",
      explanation: ["No available listing satisfies every stated hard constraint. Prices above the budget were not recommended."],
    };
    const scored = candidates.map(({ group, listing }) => {
      const priceScore = requirement.budgetMax && listing.product.price !== undefined
        ? Math.max(0, (requirement.budgetMax - listing.product.price) / requirement.budgetMax) * 40 : 0;
      const ratingScore = (listing.product.rating ?? 0) * 10;
      const reviewScore = listing.product.reviews ? Math.min(10, Math.log10(listing.product.reviews + 1) * 2) : 0;
      return { group, listing, score: priceScore + ratingScore + reviewScore, reasons: reasonsFor(group, listing, requirement) };
    }).sort((a, b) => b.score - a.score);
    const cheapest = [...scored].filter((item) => item.listing.product.price !== undefined)
      .sort((a, b) => (a.listing.product.price ?? Infinity) - (b.listing.product.price ?? Infinity))[0];
    const bestRated = [...scored].filter((item) => item.listing.product.rating !== undefined)
      .sort((a, b) => (b.listing.product.rating ?? -1) - (a.listing.product.rating ?? -1))[0];
    const fastestDelivery = [...scored].filter((item) => deliveryRank(item.listing.product.delivery) !== undefined)
      .sort((a, b) => (deliveryRank(a.listing.product.delivery) ?? Infinity) - (deliveryRank(b.listing.product.delivery) ?? Infinity))[0];
    return {
      status: "ok", bestOverall: scored[0], cheapest, fastestDelivery, bestRated,
      explanation: scored[0].reasons,
    };
  }
}
