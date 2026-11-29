export type Portal = "admin" | "student" | "counsellor";
export async function call<T>(portal: Portal, path: string, method = "GET", payload?: unknown): Promise<T> {
  const response = await fetch(`/api/v1/${portal}/engagement${path}`, { method, cache: "no-store",
    headers: payload === undefined ? undefined : { "Content-Type": "application/json" }, body: payload === undefined ? undefined : JSON.stringify(payload) });
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    throw new Error(failure?.error?.message ?? (response.status === 401 ? "Sign in to continue." : "This action is unavailable."));
  }
  return response.status === 204 ? undefined as T : response.json();
}
export const value = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
export const ist = (value: string) => value ? new Date(value + ":00+05:30").toISOString() : undefined;
export const local = (value?: string | null) => value ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(value)) + " IST" : "—";
export const readable = (value: string) => value.replaceAll("_", " ").toLowerCase();
export function safeLink(value?: string | null) {
  try {
    const parsed = value && new URL(value);
    return parsed && parsed.protocol === "https:" && !parsed.username && !parsed.password ? parsed.href : undefined;
  } catch { return undefined; }
}
export type Group = { id: string; name: string; slug: string; description: string; guidelines: string; category: string; active: boolean;
  discovery: boolean; accessLevel: string; admissionYear: number | null; requiredPlanId?: string | null; membership?: string | null; eligible?: boolean };
export type Person = { id: string; firstName: string; lastName: string | null };
export type Member = { id: string; studentId: string; state: string; student: Person };
export type Post = { id: string; title: string; content: string; kind: string; mine?: boolean; pinned?: boolean; moderationState?: string;
  publishedAt: string; community?: { name: string }; _count?: { comments: number }; comments?: Comment[] };
export type Comment = { id: string; body: string; parentId: string | null; role: string; accepted: boolean; mine: boolean };
export type Resource = { id: string; title: string; category: string; summary: string; sourceUrl: string; membersOnly?: boolean; approvedAt?: string | null };
export type Publication = { id: string; kind: string; title: string; body: string; sourceUrl: string | null; publishAt: string; expiresAt?: string | null;
  withdrawnAt?: string | null; startsAt: string | null; endsAt: string | null; closesAt: string | null; capacity: number | null; venue: string | null;
  important: boolean; registered?: boolean; booked?: number; _count?: { registration: number } };
