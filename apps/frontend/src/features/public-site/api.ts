import "server-only";
import { cache } from "react";

export const publicApi = cache(async <T>(path: string): Promise<T | null> => {
  const origin = process.env.API_URL ?? "http://127.0.0.1:4000";
  const response = await fetch(origin + "/api/v1/" + path, { cache: "no-store", signal: AbortSignal.timeout(4500) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Public directory temporarily unavailable");
  return response.json();
});

export function websiteOrigin() {
  const value = process.env.SITE_URL;
  if (!value || !URL.canParse(value)) return undefined;
  const parsed = new URL(value);
  return ["https:", "http:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? parsed.origin : undefined;
}
