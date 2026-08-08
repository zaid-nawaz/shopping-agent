import { z } from "zod";

export const RequirementSchema = z.object({
  category: z.string().min(1),
  brand: z.string().min(1).optional(),
  budgetMax: z.number().positive().optional(),
  currency: z.string().length(3).optional(),
  storageMin: z.number().positive().optional(),
  ramMin: z.number().positive().optional(),
  priorities: z.array(z.string().min(1)).default([]),
  otherConstraints: z.array(z.string().min(1)).default([]),
});

export type ShoppingRequirement = z.infer<typeof RequirementSchema>;
