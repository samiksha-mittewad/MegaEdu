export const root = "/api/v1/student/portal";
export async function request<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  const response = await fetch(root + path, {
    method, cache: "no-store", headers: data === undefined ? undefined : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    throw new Error(failure?.error?.message ?? (response.status === 401 ? "Your session has ended. Sign in to continue." : "We couldn’t complete that action. Try again."));
  }
  return response.status === 204 || !response.headers.get("content-type")?.includes("json") ? undefined as T : response.json();
}

export type College = { id: string; name: string; city: string; state: string; type: string; officialWebsite: string | null };
export type Application = { id: string; cycle: number; status: string; confirmedAt: string | null; updatedAt: string; college: { name: string }; course: { name: string } };
export type Meeting = { id: string; title: string; startsAt: string; durationMinutes: number; mode: string; status: string; externalUrl: string | null; counsellor: { displayName: string } | null };
export type Journey = {
  profile: { firstName: string; onboardingCompletedAt: string | null; profileCompletion: number } | null;
  applications: Application[]; meetings: Meeting[];
  documents: (DocumentEntry & { type: { name: string } })[];
  counsellor: { displayName: string; specialisation: string | null } | null;
  reminders: { id: string; title: string; startsAt: string }[];
  shortlist: number;
  documentsNeeded: number;
  nextMeeting: Meeting | null;
  asOf: string;
};
export const displayStatus = (status: string) => status.toLowerCase().replaceAll("_", " ");
export const time = (value: string) => new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
}).format(new Date(value));
export function safeWebsite(value: string | null) {
  try { return value && ["https:", "http:"].includes(new URL(value).protocol) ? value : undefined; }
  catch { return undefined; }
}


export type DocumentEntry = {
  id: string; originalName: string; status: string; createdAt: string; requirementId: string | null;
  replacesId: string | null; studentFeedback?: string | null; replacement: { id: string } | null;
};
export type OfficialDeadline = { id: string; title: string; authority: string; sourceUrl: string; dueAt: string };
