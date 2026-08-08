import { describe, expect, it } from "vitest";
import { RuleBasedRequirementParser } from "../src/parsing/requirement-parser.js";

describe("RuleBasedRequirementParser", () => {
  const parser = new RuleBasedRequirementParser();
  it("separates explicit hard constraints from priorities", () => {
    expect(parser.parse("I need an iPhone under ₹70k with 256GB and a great camera.")).toEqual({
      category: "smartphone", brand: "Apple", budgetMax: 70000, currency: "INR", storageMin: 256,
      priorities: ["camera"], otherConstraints: [],
    });
  });
  it("does not invent missing constraints", () => {
    expect(parser.parse("Find a Samsung phone. Prioritize battery.")).toEqual({
      category: "smartphone", brand: "Samsung", priorities: ["battery"], otherConstraints: [],
    });
  });
  it("requires an explicit category", () => {
    expect(() => parser.parse("Under ₹70,000 with a good camera")).toThrow("category");
  });
  it("does not treat RAM as storage", () => {
    expect(parser.parse("I want a laptop with 16GB RAM.")).toEqual({
      category: "laptop", ramMin: 16, priorities: [], otherConstraints: [],
    });
  });
  it("accepts arbitrary explicit product categories and constraints", () => {
    expect(parser.parse("I need waterproof running shoes under ₹8,000 in size 9.")).toEqual({
      category: "waterproof running shoes", budgetMax: 8000, currency: "INR",
      priorities: [], otherConstraints: ["size 9", "waterproof"],
    });
  });
});
