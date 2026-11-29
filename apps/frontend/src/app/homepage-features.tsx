import Image from "next/image";
export { Enquiry } from "./enquiry";

type Story = { id: string; displayName: string; result: string; college: string; course: string; year: number; photoPath: string };

export async function Results() {
  let stories: Story[] = [];
  let empty = "Verified student results will appear here once approved for publication.";
  try {
    const api = process.env.API_URL ?? "http://127.0.0.1:4000";
    const response = await fetch(api + "/api/v1/results", { cache: "no-store", signal: AbortSignal.timeout(3000) });
    if (!response.ok) throw new Error();
    stories = (await response.json()).data;
  } catch {
    empty = "Student results are temporarily unavailable.";
  }
  return <section id="results" className="section ivory scroll-mt-24">
    <span className="kicker">STUDENT OUTCOMES</span>
    <h2>Previous admission results</h2>
    {stories.length ? <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{stories.map(story =>
      <article className="overflow-hidden rounded-2xl bg-white shadow-sm" key={story.id}>
        {/^\/results\/[\w-]+\.(jpg|jpeg|png|webp)$/i.test(story.photoPath) && <Image className="aspect-[4/3] w-full object-cover" src={story.photoPath} width={480} height={360} alt={`Portrait of ${story.displayName}`}/>}
        <div className="p-5"><p>{story.year}</p><h3 className="text-xl font-bold">{story.displayName}</h3><strong>{story.result}</strong><p>{story.course} · {story.college}</p></div>
      </article>)}</div> : <p>{empty}</p>}
  </section>;
}
