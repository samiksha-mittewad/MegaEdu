import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { CollegeDirectory, type College } from "./ui/college-directory";
import { EmptyState } from "./ui/states";
import { VerifiedCount } from "./ui/motion";

type SiteContent = {
  brandName?: string;
  businessName?: string;
  businessDescription?: string;
  address?: string;
  openingHours?: string;
  phone?: string;
  email?: string;
  whatsapp?: string;
  social?: { label: string; url: string }[];
  testimonials?: { name: string; quote: string }[];
};

export async function getPublicSite() {
  const empty = { content: {}, colleges: [], outcomes: 0, unavailable: true } as {
    content: SiteContent;
    colleges: College[];
    outcomes: number;
    unavailable: boolean;
  };
  try {
    const api = process.env.API_URL ?? "http://127.0.0.1:4000";
    const response = await fetch(api + "/api/v1/public/site", { cache: "no-store", signal: AbortSignal.timeout(2500) });
    if (response.ok) return { ...empty, ...await response.json(), unavailable: false } as typeof empty;
  } catch {}
  return empty;
}

export function PublicDirectory({ site }: { site: Awaited<ReturnType<typeof getPublicSite>> }) {
  return <>
    <section id="about" className="site-width section editorial">
      <div className="section-heading"><p className="eyebrow">About MEGA’S</p><h2>Local guidance for a big decision.</h2></div>
      <div className="section-heading"><p>{site.content.businessDescription ?? "Based in Akola, Maharashtra, we help medical and engineering applicants compare courses, shortlist colleges and prepare for admission counselling."}</p><a className="text-action" href="#pathways">Explore course pathways →</a></div>
    </section>
    <section id="colleges" className="section surface-muted">
      <div className="site-width">
        <div className="section-heading"><p className="eyebrow">College directory</p><h2>Explore verified listings.</h2><p>Use the college name, location or type to narrow the directory.</p></div>
        <div className="mt-6">{site.colleges.length ? <CollegeDirectory colleges={site.colleges}/> : <EmptyState title={site.unavailable ? "College listings are temporarily unavailable" : "Verified listings are being prepared"}>{site.unavailable ? "Try again shortly." : "Ask a counsellor about narrowing your options."}</EmptyState>}</div>
        <Link className="text-action mt-3" href="/medical-colleges">Browse medical colleges →</Link>
      </div>
    </section>
    <section id="testimonials" className="site-width section editorial">
      <div className="section-heading"><p className="eyebrow">Student testimonials</p><h2>Perspectives from students.</h2>
        {site.outcomes > 0 && <a href="#results" className="text-action"><VerifiedCount count={site.outcomes}/> published, verified admission records</a>}
      </div>
      {site.content.testimonials?.length ? <div className="space-y-4">{site.content.testimonials.map(({ name, quote }) => <figure className="public-result public-result-content" key={name + quote}><blockquote>{quote}</blockquote><figcaption className="mt-3 font-semibold">{name}</figcaption></figure>)}</div> : <EmptyState title={site.unavailable ? "Student testimonials are temporarily unavailable" : "Student testimonials are awaiting publication"}>Approved accounts will appear here.</EmptyState>}
    </section>
  </>;
}

export function PublicContact({ content }: { content: SiteContent }) {
  return <>
    {content.businessName && <p>{content.businessName}</p>}
    {content.address && <address>{content.address}</address>}
    {content.openingHours && <p>{content.openingHours}</p>}
    {content.phone && <a href={`tel:${content.phone}`}><Phone size={15} aria-hidden="true"/>{content.phone}</a>}
    {content.email && <a href={`mailto:${content.email}`}><Mail size={15} aria-hidden="true"/>{content.email}</a>}
    {content.social?.map(({ label, url }) => <a key={url} href={url}>{label}</a>)}
    {content.whatsapp && <a href={`https://wa.me/${content.whatsapp}`} target="_blank" rel="noreferrer"><MessageCircle size={16} aria-hidden="true"/>WhatsApp</a>}
  </>;
}
