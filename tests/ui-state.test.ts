import { describe, expect, it } from "vitest";
import { initialShoppingUiState, progressState } from "../src/ui/ui-state.js";

describe("shopping UI state", () => {
  it("exposes understandable loading, error, and approval states", () => {
    expect(initialShoppingUiState.phase).toBe("idle");
    expect(progressState("searching_amazon").message).toBe("Searching Amazon...");
    expect(progressState("error").message).toContain("could not complete");
    expect(progressState("selected").message).toContain("explicit approval");
  });
});
