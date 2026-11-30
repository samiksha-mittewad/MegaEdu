import { outcomeImage, revocableImage } from "@/features/public-site/image-path";
import Image from "next/image";
import { EmptyState } from "./ui/states";
import { Skeleton } from "./ui/states";
import { Suspense } from "react";
export { Enquiry } from "./enquiry";

type Story = { id: string; displayName: string; result: string; college: string; course: string; year: number | null; photoPath: string | null };

async function ResultsList() {
  let stories: Story[];
  try {
    const api = process.env.API_URL ?? "http://127.0.0.1:4000";
    const response = await fetch(api + "/api/v1/results", { cache: "no-store", signal: AbortSignal.timeout(3000) });
    if (!response.ok) throw new Error();
    stories = (await response.json()).data;
  } catch {
    return <EmptyState title="Admission results are temporarily unavailable">Please try again later.</EmptyState>;
  }
  return stories.length ? <div className="results-grid">{stories.map(story =>
    <article className="public-result" key={story.id}>
      {outcomeImage(story.photoPath) && <Image unoptimized={revocableImage(story.photoPath)} src={story.photoPath} width={480} height={360} sizes="(max-width: 600px) 92vw, (max-width: 1024px) 45vw, 380px" alt={`Portrait of ${story.displayName}`}/>}
      <div className="public-result-content"><p>{story.year}</p><h3>{story.displayName}</h3><strong>{story.result}</strong><p>{[story.course, story.college].filter(Boolean).join(" · ")}</p></div>
    </article>)}</div> : <EmptyState title="Verified admission results are awaiting publication">Student outcomes will appear here once they’re approved for publication.</EmptyState>;
}

export function Results() {
  return <section id="results" className="site-width section editorial">
    <div className="section-heading"><p className="eyebrow">Student outcomes</p><h2>Previous admission results.</h2><p>See published results shared with student permission.</p></div>
    <Suspense fallback={<Skeleton label="Loading verified admission results"/>}><ResultsList/></Suspense>
  </section>;
}
