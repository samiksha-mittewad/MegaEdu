import { ResultGallery, type PublishedResult } from "./result-gallery";
import { demoResults } from "./demo-results";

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
    <div className="student-title"><h1>Results & success stories</h1><p>Explore student results and sample admission journeys.</p></div>
    {unavailable && <div className="student-panel mb-5"><p>Published results couldn’t be loaded. Demo examples are shown below.</p><a href="/student/results">Reload results</a></div>}
    <ResultGallery results={[...results, ...demoResults]}/>
  </section>;
}
