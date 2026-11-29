import Link from "next/link";
import { ResultGallery, type PublishedResult } from "./result-gallery";

export async function StudentResults() {
  let results: PublishedResult[] = [];
  let unavailable = false;
  try {
    const response = await fetch((process.env.API_URL ?? "http://127.0.0.1:4000") + "/api/v1/results", {
      cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error();
    results = (await response.json()).data;
  } catch {
    unavailable = true;
  }
  return <section>
    <div className="student-title"><h1>Results & success stories</h1><p>Explore published admission outcomes shared with student permission.</p></div>
    {unavailable && <div className="student-panel mb-5"><p>Published results couldn’t be loaded.</p><Link href="/student/results">Reload results</Link></div>}
    <ResultGallery results={results}/>
  </section>;
}
