import { z } from "zod";

export const academicsSchema = z.object({
  city: z.string().trim().max(100),
  state: z.string().trim().max(100),
  examName: z.string().trim().max(80),
  marksPercent: z.number().min(0).max(100).nullable(),
});

export function withProfileCompletion(fields: z.infer<typeof academicsSchema>) {
  const profileCompletion = 20 * [true, !!fields.city, !!fields.state, !!fields.examName, fields.marksPercent !== null].filter(Boolean).length;
  return { ...fields, profileCompletion };
}
