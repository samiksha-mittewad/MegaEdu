import { toCatalogue, type PublishedCatalogue } from "./catalogue-contract";

export async function getPublishedCatalogue() {
  try {
    const origin = process.env.API_URL ?? "http://127.0.0.1:4000";
    const response = await fetch(origin + "/api/v1/neet/catalogue", { cache:"no-store", signal:AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    return toCatalogue((await response.json() as { data: PublishedCatalogue }).data);
  } catch { return null; }
}
