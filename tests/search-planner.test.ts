import { describe, expect, it } from "vitest";
import { SearchPlanner } from "../src/planning/search-planner.js";

describe("SearchPlanner", () => {
  it("builds a query from explicit category, hard constraints, and preferences", () => {
    const plans = new SearchPlanner().plan({
      category: "smartphone", budgetMax: 70000, storageMin: 256, currency: "INR",
      priorities: ["camera"], otherConstraints: [],
    }, ["amazon", "flipkart"]);
    expect(plans).toEqual([
      { storeId: "amazon", query: "smartphone 256GB camera", budgetMax: 70000 },
      { storeId: "flipkart", query: "smartphone 256GB camera", budgetMax: 70000 },
    ]);
  });
  it("keeps non-electronics categories and their explicit constraints in the store query", () => {
    const [plan] = new SearchPlanner().plan({ category: "running shoes", budgetMax: 8000, currency: "INR", priorities: [], otherConstraints: ["size 9", "waterproof"] }, ["amazon"]);
    expect(plan).toEqual({ storeId: "amazon", query: "running shoes size 9 waterproof", budgetMax: 8000 });
  });
});
