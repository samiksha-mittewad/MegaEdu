export type Role = "admin" | "student" | "counsellor";
export type Benefit = { key: string; name: string; description?: string; unit: string; quantity: number | null };
export type Package = { name: string; slug: string; shortDescription: string; description: string; category: string; stream: string; year: number | null;
  pricePaise: number; validityDays: number; sessions: number | null; benefits: Benefit[]; exclusions: string; eligibility: string;
  appointmentBenefits: string; terms: string; termsVersion: string; public: boolean; order: number; version?: number };
export type Plan = { id: string; name: string; enrolmentStatus: string; startsAt: string; validityEndsAt: string; version: number; student: { firstName: string; lastName: string | null } };
export type Payment = { id: string; status: string; paidAt: string; method: string; amountPaise: number; receiptNumber: string | null; providerReference?: string | null;
  refunds: { amountPaise: number; createdAt: string }[] };
export type Detail = { id: string; status: string; counsellor?: string; validityEndsAt: string; startsAt: string; version: number;
  package: Pick<Package, "name" | "benefits" | "terms" | "termsVersion" | "appointmentBenefits" | "exclusions">;
  sessions: { capacity: number | null; consumed: number; reserved: number };
  usage: { id: string; benefitKey: string; quantity: number; createdAt: string; reversedAt?: string | null; meeting?: { status: string } | null }[];
  agreement?: { pricePaise: number; discountPaise: number; discountReason: string; taxPaise: number; customConditions: string; termsAcceptance: string };
  contracted?: number; due?: number; credits?: number; writeOffs?: number; gross?: number; refunds?: number; net?: number; outstanding?: number;
  instalments?: { id: string; amountPaise: number; dueAt: string; outstanding: number; position: number }[]; payments?: Payment[];
  amendments?: { id: string; description: string; newExpiry?: string; addedPaise: number; extraSessions: number }[] };
const format = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
export const inr = (paise: number) => format.format(paise / 100);
export const value = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
export function paise(input: string) {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(input)) throw new Error("Enter an INR amount with at most two decimal places.");
  const [whole, decimal = ""] = input.split(".");
  return Number(whole + decimal.padEnd(2, "0"));
}
export const ist = (input: string) => input ? new Date(input + (input.includes("T") ? ":00+05:30" : "T00:00:00+05:30")).toISOString() : undefined;
export const when = (input?: string | null) => input ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(input)) : "—";
export async function commercial<T>(role: Role, path: string, method = "GET", data?: unknown): Promise<T> {
  const response = await fetch(`/api/v1/${role}/commercial${path}`, { method, cache: "no-store", headers: data === undefined ? undefined : { "Content-Type": "application/json" }, body: data === undefined ? undefined : JSON.stringify(data) });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error?.message ?? (response.status === 403 ? "You do not have permission for this action." : "Couldn’t complete the request. Try again."));
  }
  return response.status === 204 ? undefined as T : response.json();
}
