import { z } from "zod";

export const NormalizedProductSchema = z.object({
  productId: z.string().min(1),
  title: z.string().min(1),
  brand: z.string().min(1).optional(),
  model: z.string().min(1).optional(),
  storageGB: z.number().positive().optional(),
  ramGB: z.number().positive().optional(),
  color: z.string().min(1).optional(),
  price: z.number().nonnegative().optional(),
  currency: z.string().length(3).optional(),
  delivery: z.string().min(1).optional(),
  seller: z.string().min(1).optional(),
  rating: z.number().min(0).max(5).optional(),
  reviews: z.number().int().nonnegative().optional(),
  url: z.string().url(),
  source: z.string().min(1),
});

export type NormalizedProduct = z.infer<typeof NormalizedProductSchema>;
