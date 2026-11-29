import { z } from "zod";

export const id = z.string().trim().min(1).max(100);
export const money = z.number().int().min(0).max(100_000_000);
export const amount = money.min(1);
export const date = z.iso.datetime({ offset: true }).transform(value => new Date(value));
export const title = z.string().trim().min(2).max(140);
export const description = z.string().trim().min(2).max(5000);
export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80);
export const benefits = z.array(z.object({ key: slug.refine(key => key !== "session"), name: title, description: description.optional(),
  unit: title, quantity: z.number().int().min(1).max(10000).nullable() }).strict()).max(30)
  .refine(items => new Set(items.map(item => item.key)).size === items.length, "Benefit identifiers must be unique.");
export const packageSchema = z.object({
  name: title, slug: slug.refine(value => value !== "compare", "Choose a slug other than compare."), shortDescription: z.string().trim().min(2).max(300), description,
  category: title, stream: title, year: z.number().int().min(2000).max(2100).nullable(), pricePaise: money,
  validityDays: z.number().int().min(1).max(3650), sessions: z.number().int().min(0).max(10000).nullable(),
  benefits, exclusions: z.string().trim().max(2500), eligibility: z.string().trim().max(1000),
  appointmentBenefits: z.string().trim().max(1000), terms: description, termsVersion: id,
  public: z.boolean(), order: z.number().int().min(0).max(10000),
}).strict();
export type Package = z.infer<typeof packageSchema>;
export const paymentMethods = z.enum(["CASH", "UPI", "BANK_TRANSFER", "CHEQUE", "OTHER"]);
export const paymentInput = z.object({
  requestKey: z.uuid(), amountPaise: amount, method: paymentMethods, paidAt: date,
  providerReference: z.string().trim().min(2).max(120).optional(),
}).strict().refine(input => input.method === "CASH" || !!input.providerReference, "A transaction reference is required.");
export const discountInput = z.object({ fixedPaise: money.optional(), basisPoints: z.number().int().min(0).max(10000).optional(),
  reason: title }).strict().refine(discount => (discount.fixedPaise === undefined) !== (discount.basisPoints === undefined));
export const agreementSchema = z.object({
  package: packageSchema, studentName: title, approverId: id, termsAcceptance: title, customConditions: z.string().trim().max(3000),
  pricePaise: money, discountPaise: money, discountReason: z.string(), taxBasisPoints: z.number().int().min(0).max(10000), taxPaise: money,
});
export const instalmentInput = z.object({ amountPaise: amount, dueAt: date }).strict();
export const percentPaise = (paise: number, basisPoints: number) => Number((BigInt(paise) * BigInt(basisPoints) + 5000n) / 10000n);
export class CommercialError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
export const invalid = (message: string) => new CommercialError(422, message);
export const missing = () => new CommercialError(404, "Record unavailable.");
export const conflict = (message: string) => new CommercialError(409, message);

export function allocationsFor(amountPaise: number, obligations: { id: string; outstanding: number }[]) {
  let remaining = amountPaise;
  const parts = [];
  for (const obligation of obligations) {
    if (obligation.outstanding <= 0) continue;
    const share = Math.min(remaining, obligation.outstanding);
    if (share > 0) parts.push({ instalmentId: obligation.id, amountPaise: share });
    remaining -= share;
    if (!remaining) break;
  }
  if (remaining) throw conflict("The amount exceeds the remaining balance.");
  return parts;
}
