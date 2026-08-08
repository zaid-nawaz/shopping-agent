import { z } from "zod";
import { RequirementSchema, type ShoppingRequirement } from "../domain/requirements.js";
import type { LlmProvider } from "../llm/provider.js";

const knownBrands: Record<string, string> = {
  iphone: "Apple", apple: "Apple", samsung: "Samsung", google: "Google", pixel: "Google",
  oneplus: "OnePlus", xiaomi: "Xiaomi", vivo: "Vivo", oppo: "OPPO", nike: "Nike", adidas: "Adidas",
  puma: "Puma", sony: "Sony", lg: "LG", dell: "Dell", lenovo: "Lenovo", asus: "ASUS", bose: "Bose",
  jbl: "JBL", dyson: "Dyson", philips: "Philips", whirlpool: "Whirlpool", "titan": "Titan",
};
const categoryPatterns: Array<[RegExp, string]> = [
  [/\b(phone|smartphone|iphone|pixel)\b/i, "smartphone"],
  [/\b(laptop|notebook|macbook)\b/i, "laptop"],
  [/\b(headphones?|earbuds?)\b/i, "headphones"],
];
const priorityPatterns: Array<[RegExp, string]> = [
  [/\bcamera\b/i, "camera"], [/\bbattery\b/i, "battery"],
  [/\b(display|screen)\b/i, "display"], [/\b(performance|gaming)\b/i, "performance"],
];

function categoryFrom(text: string): string | undefined {
  const known = categoryPatterns.find(([pattern]) => pattern.test(text))?.[1];
  if (known) return known;
  const requested = text.match(/(?:i\s+(?:need|want)|find(?:\s+me)?|looking\s+for|buy)\s+(?:an?|the)?\s*(.+?)(?=\s+(?:under|below|less than|within|with|in|size|prioriti[sz]e|that has|for)\b|[.!?]|$)/i)?.[1];
  if (!requested) return undefined;
  return requested.replace(/^(?:pair of|set of)\s+/i, "").replace(/\s+/g, " ").trim() || undefined;
}

function explicitConstraints(text: string): string[] {
  const values = new Set<string>();
  const size = text.match(/\bsize\s+([\w-]+)/i); if (size) values.add(`size ${size[1]}`);
  const color = text.match(/\b(?:in|color(?:ed)?)\s+(black|white|blue|red|green|grey|gray|navy|pink|beige|brown|purple|yellow|orange)\b/i); if (color) values.add(color[1].toLowerCase());
  for (const keyword of ["waterproof", "wireless", "organic", "leather", "rechargeable", "refurbished", "foldable"]) {
    if (new RegExp(`\\b${keyword}\\b`, "i").test(text)) values.add(keyword);
  }
  return [...values];
}

/** Deterministic baseline parser. It deliberately extracts only explicit signals. */
export class RuleBasedRequirementParser {
  parse(input: string): ShoppingRequirement {
    const category = categoryFrom(input);
    if (!category) throw new Error("A product category is required (for example, running shoes, a laptop, or a coffee maker).");

    const budget = input.match(/(?:under|below|less than|within)\s*(?:\u20B9|rs\.?|inr\s*)?\s*(\d+(?:,\d{3})*(?:\.\d+)?)(?:\s*k)?\b/i);
    const usesK = budget?.[0].toLowerCase().includes("k") ?? false;
    // A RAM declaration is not implied storage; only capture a GB value when it is not followed by "RAM".
    const storage = input.match(/\b(\d+)\s*gb\b(?!\s*ram)(?:\s*(?:storage|internal|space|capacity|rom))?/i);
    const ram = input.match(/\b(\d+)\s*gb\s*ram\b/i);
    const brandKey = Object.keys(knownBrands).find((key) => new RegExp(`\\b${key}\\b`, "i").test(input));
    const priorities = priorityPatterns.filter(([pattern]) => pattern.test(input)).map(([, value]) => value);
    const hasRupees = /\u20B9|\brs\.?\b|\binr\b/i.test(input) || usesK;

    return RequirementSchema.parse({
      category,
      ...(brandKey ? { brand: knownBrands[brandKey] } : {}),
      ...(budget ? { budgetMax: Number(budget[1].replace(/,/g, "")) * (usesK ? 1000 : 1) } : {}),
      ...(budget && hasRupees ? { currency: "INR" } : {}),
      ...(storage ? { storageMin: Number(storage[1]) } : {}),
      ...(ram ? { ramMin: Number(ram[1]) } : {}),
      priorities,
      otherConstraints: explicitConstraints(input),
    });
  }
}

export class LlmRequirementParser {
  constructor(private readonly provider: LlmProvider) {}

  async parse(input: string): Promise<ShoppingRequirement> {
    const result = await this.provider.generateObject<unknown>({
      system: "Extract only explicitly stated shopping requirements. Separate hard constraints from priorities. Return JSON matching the supplied schema.",
      prompt: input,
      schema: RequirementSchema,
    });
    return RequirementSchema.parse(result);
  }
}

export const RequirementParseResultSchema = z.object({ requirement: RequirementSchema });
