import type { Metadata } from "next";
import Link from "next/link";
import { outcomeImage, revocableImage } from "@/features/public-site/image-path";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Enquiry } from "../enquiry";
import { getPublicSite, PublicContact } from "../public-site";
import { publicApi, websiteOrigin } from "@/features/public-site/api";
import { pagePath, safeLink, sections, single, type College, type Entry, type Kind, type Outcome, type Page } from "@/features/public-site/content";
import { SaveCollege } from "@/features/public-site/college-save";
import { PublicFrame } from "@/features/public-site/frame";

type Props = { params: Promise<{ site: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const extras: Record<string, string> = {
  "college-comparison": "College comparison", appointments: "Request a counselling appointment", contact: "Contact MEGA’S Education", "success-stories": "Student success stories",
  achievements: "Verified achievements", testimonials: "Student testimonials", gallery: "Student results gallery",
};
const paths = new Set([...Object.keys(sections), ...Object.keys(extras)]);
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const prefix = "public/content/";
function parsePath(site: string[]) {
  const [kind, slug] = site;
  if (site.length > 2 || kind === "home" || !paths.has(kind) || (slug && (!slugPattern.test(slug) || slug.length > 100 || (kind in extras && kind !== "success-stories") || single.has(kind)))) notFound();
  return { kind, slug };
}
async function loadEntry(kind: string, slug: string) {
  return publicApi<Entry & { colleges?: College[] }>(`${prefix}${kind}/${slug}`);
}
type CollegeDetails = College & { detail: Entry | null; courses: { slug: string; title: string }[] };
async function outcomes() {
  return (await publicApi<{ data: Outcome[] }>("results"))?.data ?? [];
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { kind, slug } = parsePath((await params).site);
  let title = extras[kind] ?? sections[kind as Kind];
  let description: string | undefined;
  try {
    if (kind === "colleges" && slug) {
      const value = await publicApi<CollegeDetails>("public/colleges/" + slug);
      title = value?.detail?.seoTitle || value?.name || title;
      description = value?.detail?.seoDescription || value?.detail?.summary;
    } else if (kind === "success-stories" && slug) {
      title = (await outcomes()).find(item => item.id === slug)?.displayName ?? title;
    } else if (slug || single.has(kind)) {
      const value = await loadEntry(kind, slug ?? kind);
      title = value?.seoTitle || value?.title || title;
      description = value?.seoDescription || value?.summary;
    }
  } catch {}
  const path = slug ? `/${kind}/${slug}` : kind === "gallery" || kind === "achievements" ? "/success-stories" : "/" + kind;
  const origin = websiteOrigin();
  const query = await searchParams;
  return { title: `${title} | MEGA’S Education`, description,
    alternates: origin ? { canonical: origin + path } : undefined,
    openGraph: { title, description, url: origin ? origin + path : undefined },
    robots: kind === "college-comparison" || Object.keys(query).length ? { index: false, follow: true } : undefined };
}

const tuition = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(paise / 100);
const date = (value: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(value));
function Source({ url }: { url?: string | null }) {
  const href = safeLink(url);
  return href ? <a className="text-action" href={href}>Visit source →</a> : null;
}
async function TeamLink() {
  const team = await publicApi<Page<Entry>>(prefix + "our-team").catch(() => null);
  return team?.total ? <Link href="/our-team" className="text-action">Meet the team →</Link> : null;
}
function RequestGuidance() {
  return <div><Link href="/appointments" className="button">Request counselling</Link></div>;
}
function Article({ entry }: { entry: Entry & { colleges?: College[] } }) {
  const facts = [
    ["Qualification", entry.qualification], ["Stream", entry.stream], ["Duration", entry.durationMonths ? `${entry.durationMonths} months` : ""],
    ["Entrance examination", entry.exam], ["Admission pathway", entry.route], ["Affiliation", entry.affiliation], ["Recognition", entry.recognition], ["Verified annual tuition", entry.annualTuitionPaise ? tuition(entry.annualTuitionPaise) : ""],
  ];
  return <>
    {entry.subtitle && <p className="eyebrow">{entry.subtitle}</p>}
    {entry.image && <Image unoptimized={revocableImage(entry.image)} src={entry.image} alt={entry.imageAlt ?? ""} width={800} height={480} className="publication-image"/>}
    {facts.some(([, value]) => value) && <dl className="publication-card publication-grid">{facts.filter(([, value]) => value).map(([label, value]) =>
      <div key={label}><dt><strong>{label}</strong></dt><dd>{value}</dd></div>)}</dl>}
    <p className="publication-copy">{entry.content}</p>
    <div className="publication-actions"><Source url={entry.source}/>{entry.publishedAt && <span>Reviewed {date(entry.publishedAt)}</span>}</div>
    {entry.colleges?.length ? <section className="publication-stack"><h2>Related colleges</h2><ul className="publication-stack">{entry.colleges.map(college =>
      <li key={college.slug}><Link href={`/colleges/${college.slug}`}>{college.name} · {college.city}</Link></li>)}</ul></section> : null}
    {entry.kind === "courses" && <p>Confirm institution-specific eligibility and current admission requirements with the issuing authority.</p>}
  </>;
}

function filters(kind: string) {
  if (kind === "colleges") return [["q", "Name, city or state"], ["state", "State"], ["type", "Ownership or institution type"], ["course", "Published course slug"], ["recognition", "Recognition"], ["exam", "Entrance examination"], ["route", "Admission pathway"], ["maxTuition", "Maximum annual tuition (INR)"]];
  if (kind === "courses") return [["q", "Course name"], ["stream", "Stream"], ["qualification", "Qualification"], ["duration", "Duration (months)"], ["exam", "Entrance examination"], ["route", "Admission pathway"]];
  return [["q", "Search by title or topic"]];
}
function Search({ kind, query }: { kind: string; query: URLSearchParams }) {
  return <form method="get" action={"/" + kind} className="publication-search">
    <div className="form-grid">{filters(kind).filter(([name]) => name !== "course").map(([name, label]) => <label className="field-label" key={name}>{label}
      <input className="field" name={name} type={["duration", "maxTuition"].includes(name) ? "number" : name === "q" ? "search" : "text"} min={["duration", "maxTuition"].includes(name) ? 1 : undefined} max={name === "duration" ? 120 : undefined} maxLength={100} defaultValue={query.get(name) ?? ""}/></label>)}
      {kind === "colleges" && <><label className="field-label">Sort by<select className="field" name="sort" defaultValue={query.get("sort") ?? "name"}>
        <option value="name">Name</option><option value="recent">Recently verified</option></select></label>
        <label className="field-label">View<select className="field" name="view" defaultValue={query.get("view") ?? "grid"}><option value="grid">Grid</option><option value="list">List</option></select></label>
        {query.has("course") && <input type="hidden" name="course" value={query.get("course") ?? ""}/>}</>}
    </div><button className="button">Search</button>{query.size > 0 && <Link className="text-action ml-4" href={"/" + kind}>Clear filters</Link>}
  </form>;
}
function Pages({ kind, query, total, page }: { kind: string; query: URLSearchParams; total: number; page: number }) {
  const href = (number: number) => {
    const next = new URLSearchParams(query);
    next.set("page", String(number));
    return `/${kind}?${next.toString()}`;
  };
  return <nav className="publication-actions" aria-label="Directory pages">{page > 1 && <Link href={href(page - 1)}>Previous</Link>}
    <span>{total} results · Page {page}</span>{total > page * 12 && <Link href={href(page + 1)}>Next</Link>}</nav>;
}
function queryFor(kind: string, input: Awaited<Props["searchParams"]>) {
  const picked = new URLSearchParams();
  for (const key of [...filters(kind).map(([name]) => name), "page", "view", "sort"]) {
    const value = input[key];
    if (typeof value !== "string" || !value.trim()) continue;
    const normalized = value.trim().slice(0, 100);
    if ((key === "page" && !/^[1-9][0-9]{0,3}$/.test(normalized)) ||
        (key === "duration" && (!/^\d+$/.test(normalized) || Number(normalized) < 1 || Number(normalized) > 120)) ||
        (key === "maxTuition" && (!/^\d+$/.test(normalized) || Number(normalized) < 1 || Number(normalized) > 10000000)) ||
        (key === "course" && !slugPattern.test(normalized)) ||
        (key === "sort" && !["name", "recent"].includes(normalized)) || (key === "view" && !["grid", "list"].includes(normalized))) continue;
    picked.set(key, normalized);
  }
  return picked;
}
async function Directory({ kind, query }: { kind: Kind; query: URLSearchParams }) {
  const isCollege = kind === "colleges";
  const path = isCollege ? "public/colleges" : prefix + kind;
  const data = await publicApi<Page<Entry | College>>(`${path}?${query.toString()}`);
  if (kind === "our-team" && !query.size && !data?.total) notFound();
  return <PublicFrame title={sections[kind]} summary={isCollege ? "Find verified institutions by name, location and ownership." : undefined}>
    <Search kind={kind} query={query}/>
    {!data?.items.length && <p>No published listings match this view.</p>}
    {isCollege && !!data?.items.length && <form id="public-college-comparison" action="/college-comparison" method="get" className="publication-actions">
      <button className="button button-outline">Compare selected colleges</button><span>Choose two to four colleges from this page.</span></form>}
    <div className={query.get("view") === "list" ? "publication-stack" : "publication-grid"}>
      {data?.items.map(item => <article key={item.slug} className="publication-card publication-stack">
        {"title" in item && item.image && <Image src={item.image} alt={item.imageAlt ?? ""} width={480} height={288}/>}
        {"title" in item && item.subtitle && <p className="eyebrow">{item.subtitle}</p>}
        <h2><Link href={pagePath(kind, item.slug)}>{"title" in item ? item.title : item.name}</Link></h2>
        <p>{"summary" in item ? item.summary : [item.city, item.state, item.type].filter(Boolean).join(" · ")}</p>
        {"name" in item && <><Source url={item.officialWebsite}/>{item.recognition && <p>{item.recognition}</p>}
          <p>{item.annualTuitionPaise ? `${tuition(item.annualTuitionPaise)} verified annual tuition` : "Verified tuition unavailable"}</p></>}
        <Link className="text-action" href={pagePath(kind, item.slug)}>View details →</Link>
        {"name" in item && <><label className="neet-check"><input type="checkbox" name="college" value={item.slug} form="public-college-comparison"/>
          Compare {item.name}</label><SaveCollege collegeId={item.id}/></>}
      </article>)}
    </div>
    {data && <Pages kind={kind} query={query} total={data.total} page={data.page}/>}
    {kind === "colleges" && <Link href="/compare-colleges" className="text-action">Compare medical colleges →</Link>}
  </PublicFrame>;
}

export default async function PageRoute({ params, searchParams }: Props) {
  const { kind, slug } = parsePath((await params).site);
  if (kind === "college-comparison") {
    const selected = (await searchParams).college;
    const slugs = [...new Set((Array.isArray(selected) ? selected : selected ? [selected] : []).filter(value => value.length <= 100 && slugPattern.test(value)))];
    const colleges = slugs.length >= 2 && slugs.length <= 4
      ? (await Promise.all(slugs.map(value => publicApi<CollegeDetails>("public/colleges/" + value)))).filter(item => item !== null)
      : [];
    return <PublicFrame title={extras[kind]} parent={{ href: "/colleges", label: sections.colleges }}>
      {colleges.length < 2 ? <p>Choose two to four verified colleges from the directory to compare them.</p> : <div className="publication-grid">
        {colleges.map(college => <article key={college.id} className="publication-card publication-stack">
          <h2><Link href={`/colleges/${college.slug}`}>{college.name}</Link></h2><p>{college.city}, {college.state} · {college.type}</p>
          <dl><dt>Verified annual tuition</dt><dd>{college.detail?.annualTuitionPaise ? tuition(college.detail.annualTuitionPaise) : "Unavailable"}</dd>
            <dt>Recognition</dt><dd>{college.detail?.recognition || "Unavailable"}</dd>
            <dt>Affiliation</dt><dd>{college.detail?.affiliation || "Unavailable"}</dd>
            <dt>Related course guides</dt><dd>{college.courses.length ? college.courses.map(item => item.title).join(", ") : "Unavailable"}</dd></dl>
          <Source url={college.officialWebsite}/><SaveCollege collegeId={college.id}/>
        </article>)}
      </div>}
      <Link className="text-action" href="/colleges">Back to the college directory</Link>
    </PublicFrame>;
  }
  if (kind === "contact" || kind === "appointments") {
    const formQuery = (await searchParams).package;
    const requestedPackage = kind === "appointments" && typeof formQuery === "string" && formQuery.length <= 80 && slugPattern.test(formQuery) ? formQuery : undefined;
    const site = await getPublicSite();
    return <PublicFrame title={extras[kind]} summary={kind === "appointments" ? "Send a request and the team will contact you to discuss availability." : "Speak to the admissions team in Akola, Maharashtra."}>
      <div className="publication-grid"><div className="publication-stack"><PublicContact content={site.content}/><p>Already working with an assigned counsellor?</p><Link href="/student/calendar">Open your student calendar</Link></div>
        <Enquiry entryPoint={kind} initialMessage={requestedPackage ? "I would like to enquire about the " + requestedPackage + " counselling package." : undefined}/></div>
    </PublicFrame>;
  }
  if (["success-stories", "achievements", "gallery"].includes(kind)) {
    const entries = await outcomes();
    const selected = slug ? entries.find(item => item.id === slug) : null;
    if (slug && !selected) notFound();
    const items = selected ? [selected] : kind === "gallery" ? entries.filter(item => item.photoPath) : entries;
    return <PublicFrame title={selected?.displayName ?? extras[kind]} parent={selected ? { href: "/success-stories", label: extras[kind] } : undefined} summary="Published outcomes shared with permission.">
      {!items.length && <p>No verified results have been published yet.</p>}
      <div className="publication-grid">{items.map(item => <article key={item.id} className="publication-card publication-stack">
        {outcomeImage(item.photoPath) && <Image unoptimized={revocableImage(item.photoPath)} width={300} height={340} src={item.photoPath} alt={item.displayName}/>}
        <h2>{selected ? item.result || item.college : <Link href={`/success-stories/${item.id}`}>{item.displayName}</Link>}</h2>
        {!selected && <p>{item.result}</p>}<p>{[item.course, item.college, item.year].filter(Boolean).join(" · ")}</p>
      </article>)}</div>
    </PublicFrame>;
  }
  if (kind === "testimonials") {
    const site = await getPublicSite();
    return <PublicFrame title={extras[kind]}>{site.content.testimonials?.length ? site.content.testimonials.map((item, index) =>
      <figure key={index} className="publication-card"><blockquote>{item.quote}</blockquote><figcaption>{item.name}</figcaption></figure>) : <p>There are no published testimonials yet.</p>}</PublicFrame>;
  }
  if (kind === "colleges" && slug) {
    const college = await publicApi<CollegeDetails>("public/colleges/" + slug);
    if (!college) notFound();
    return <PublicFrame title={college.name} parent={{ href: "/colleges", label: sections.colleges }} summary={[college.city, college.state, college.type].filter(Boolean).join(" · ")}>
      {college.detail && <Article entry={college.detail}/>}
      <div className="publication-actions"><Source url={college.officialWebsite}/><span>Directory record verified {date(college.lastVerifiedAt)}</span></div>
      {college.courses.length > 0 && <section><h2>Related courses</h2><ul>{college.courses.map(course => <li key={course.slug}><Link href={`/courses/${course.slug}`}>{course.title}</Link></li>)}</ul></section>}
      <div className="publication-actions"><SaveCollege collegeId={college.id}/><Link href="/student/colleges">Open student college planner</Link><Link href="/compare-colleges">Compare medical colleges</Link></div><RequestGuidance/>
    </PublicFrame>;
  }
  if (slug || single.has(kind)) {
    const entry = await loadEntry(kind, slug ?? kind);
    if (!entry) {
      if (kind === "about") return <PublicFrame title="About MEGA’S Education" summary="Admission counselling in Akola, Maharashtra."><p>Explore courses and colleges, and get guidance preparing for the admission process.</p><TeamLink/><RequestGuidance/></PublicFrame>;
      if (kind === "faq") return <PublicFrame title={sections.faq}><p>Admission depends on eligibility, seat availability and official counselling decisions.</p><Link href="/#faq">Read common admissions questions</Link><RequestGuidance/></PublicFrame>;
      notFound();
    }
    return <PublicFrame title={entry.title} summary={entry.summary} parent={slug ? { href: "/" + kind, label: sections[kind as Kind] } : undefined}>
      <Article entry={entry}/>{kind === "about" && <TeamLink/>}{kind === "courses" && <Link href={`/colleges?course=${entry.slug}`}>Browse related institutions →</Link>}<RequestGuidance/>
    </PublicFrame>;
  }
  return <Directory kind={kind as Kind} query={queryFor(kind, await searchParams)}/>;
}
