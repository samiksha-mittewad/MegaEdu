import { MessageCircle } from "lucide-react";

export async function getPublicSite() {
  const empty = { content: {}, colleges: [], outcomes: 0 } as {
    content: { email?: string; whatsapp?: string; social?: { label: string; url: string }[]; testimonials?: { name: string; quote: string }[] };
    colleges: { id: string; name: string; city: string; state: string; type: string }[];
    outcomes: number;
  };
  try {
    const api = process.env.API_URL ?? "http://127.0.0.1:4000";
    const response = await fetch(api + "/api/v1/public/site", { cache: "no-store", signal: AbortSignal.timeout(2500) });
    if (response.ok) return await response.json() as typeof empty;
  } catch {}
  return empty;
}

export function PublicDirectory({ site }: { site: Awaited<ReturnType<typeof getPublicSite>> }) {
  return <>
    <section id="about" className="section scroll-mt-24">
      <span className="kicker">ABOUT MEGA’S EDUCATION</span>
      <h2>Why choose MEGA’s Education?</h2>
      <p className="max-w-2xl text-slate-600">Based in Akola, Maharashtra, we help medical and engineering applicants compare courses, shortlist colleges and prepare for admission counselling.</p>
      <a className="button mt-5" href="#pathways">Explore courses</a>
    </section>
    <section id="colleges" className="section ivory scroll-mt-24">
      <h2>College directory</h2>
      {site.colleges.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{site.colleges.map(college => <li className="rounded-xl bg-white p-5" key={college.id}><h3 className="font-bold">{college.name}</h3><p>{college.city}, {college.state} · {college.type}</p></li>)}</ul> : <p>Verified college listings will appear here when available.</p>}
    </section>
    <section id="testimonials" className="section scroll-mt-24">
      <h2>Student testimonials</h2>
      {!!site.outcomes && <p className="mb-4"><a href="#results" className="textButton">{site.outcomes} published, verified admission records</a></p>}
      {site.content.testimonials?.length ? <div className="grid gap-4 sm:grid-cols-2">{site.content.testimonials.map(({ name, quote }) => <figure className="rounded-xl border border-slate-200 p-5" key={name + quote}><blockquote>{quote}</blockquote><figcaption className="mt-3 font-semibold">{name}</figcaption></figure>)}</div> : <p>Student testimonials will appear here once approved for publication.</p>}
    </section>
  </>;
}

export function PublicContact({ content }: { content: Awaited<ReturnType<typeof getPublicSite>>["content"] }) {
  return <>
    {content.email && <a href={`mailto:${content.email}`}>{content.email}</a>}
    {content.social?.map(({ label, url }) => <a key={url} href={url}>{label}</a>)}
    {content.whatsapp && <a href={`https://wa.me/${content.whatsapp}`} className="help" target="_blank" rel="noreferrer" aria-label="Chat with MEGA’S Education on WhatsApp"><MessageCircle/></a>}
  </>;
}
