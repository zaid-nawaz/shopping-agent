export interface LlmProvider {
  /** Produces structured JSON. Implementations own provider-specific auth and APIs. */
  generateObject<T>(input: { system: string; prompt: string; schema: unknown }): Promise<T>;
}
