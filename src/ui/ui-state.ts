export type ShoppingUiPhase = "idle" | "understanding" | "searching_amazon" | "searching_flipkart" | "comparing" | "ready" | "error" | "selected";
export interface ShoppingUiState { phase: ShoppingUiPhase; message: string; selectedListingId?: string; error?: string }

export const initialShoppingUiState: ShoppingUiState = { phase: "idle", message: "Tell us what you are looking for." };
export function progressState(phase: ShoppingUiPhase): ShoppingUiState {
  const messages: Record<ShoppingUiPhase, string> = {
    idle: initialShoppingUiState.message, understanding: "Understanding request...", searching_amazon: "Searching Amazon...",
    searching_flipkart: "Searching Flipkart...", comparing: "Comparing listings...", ready: "Recommendations ready.",
    error: "We could not complete this search.", selected: "Listing selected. Purchase requires your explicit approval.",
  };
  return { phase, message: messages[phase] };
}
