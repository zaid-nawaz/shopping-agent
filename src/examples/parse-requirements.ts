import { RuleBasedRequirementParser } from "../parsing/requirement-parser.js";

const parser = new RuleBasedRequirementParser();
for (const input of [
  "I need an iPhone under ₹70k with 256GB and a great camera.",
  "Find a Samsung phone under ₹50,000. Prioritize battery and camera.",
  "I want a laptop with 16GB RAM.",
]) console.log(JSON.stringify(parser.parse(input), null, 2));
