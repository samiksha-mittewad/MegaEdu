import { publicApi, websiteOrigin } from "@/features/public-site/api";
import { ArrowDown, ArrowRight, ArrowUpRight, BookOpen, Building2, CalendarCheck, Compass, FileCheck2, GraduationCap, MapPin, Stethoscope } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { Skeleton } from "./ui/states";
import { Enquiry, Results } from "./homepage-features";
import { getPublicSite, PublicContact, PublicDirectory } from "./public-site";
import { Brand, PublicNavigation } from "./ui/navigation";
import { type Entry, type Page } from "@/features/public-site/content";
import { HeroEntrance, Reveal } from "./ui/motion";

const services = [
  { icon: Compass, title: "Find your direction", text: "Talk through your interests, entrance results and the pathways that fit your goals." },
  { icon: Building2, title: "Build a college shortlist", text: "Compare recognised colleges by course, location, eligibility and budget." },
  { icon: FileCheck2, title: "Get your documents ready", text: "Understand what to prepare and resolve gaps before key deadlines." },
  { icon: CalendarCheck, title: "Prepare for counselling rounds", text: "Get organised for choice filling, counselling rounds and seat allotment." },
];
const process = [
  ["Tell us your goals", "Share your academic profile, preferences and what matters to your family."],
  ["Speak with a counsellor", "Discuss your options and bring any questions you want to resolve."],
  ["Put together a plan", "Work towards a shortlist, document checklist and clear next actions."],
  ["Prepare for the next step", "Keep track of recommendations and admission milestones."],
];
const faqs = [
  ["Can I register before my entrance result?", "Yes. Start your profile early and update it when your scores, ranks or percentiles are available."],
  ["Do you guarantee admission?", "Admission depends on eligibility, seat availability and official counselling decisions. We help you assess your options and prepare."],
  ["Which streams do you support?", "Medical, healthcare and engineering pathways, including NEET, JEE and MHT-CET counselling."],
];

const origin = websiteOrigin();
const homepage = () => publicApi<Entry>("public/content/home/home").catch(() => null);
export async function generateMetadata() {
  const entry = await homepage();
  return { title: entry?.seoTitle || undefined, description: entry?.seoDescription || undefined,
    alternates: origin ? { canonical: origin + "/" } : undefined,
    openGraph: { title: entry?.seoTitle || "MEGA’S Education | Admission Counselling", url: origin ? origin + "/" : undefined } };
}

type SitePromise = ReturnType<typeof getPublicSite>;

async function DirectoryContent({ site }: { site: SitePromise }) {
  return <PublicDirectory site={await site}/>;
}

async function ContactLinks({ site }: { site: SitePromise }) {
  return <PublicContact content={(await site).content}/>;
}

async function PublishedResources() {
  const resources = await publicApi<Page<Entry>>("public/content/admission-guides").catch(() => null);
  if (!resources?.items.length) return null;
  return <section className="site-width section editorial">
    <div className="section-heading"><h2>Admission guides</h2><Link className="text-action" href="/admission-guides">Browse all guides →</Link></div>
    <ul className="space-y-4">{resources.items.slice(0, 3).map(item => <li key={item.slug}><Link className="text-action" href={`/admission-guides/${item.slug}`}>{item.title}</Link><p>{item.summary}</p></li>)}</ul>
  </section>;
}

async function ApprovedLegalLinks() {
  const catalog = await publicApi<{ pages: { kind: string; slug: string }[] }>("public/sitemap").catch(() => null);
  const labels = { "privacy-policy": "Privacy policy", "terms-and-conditions": "Terms and conditions", disclaimer: "Disclaimer" };
  return Object.entries(labels).filter(([key]) => catalog?.pages.some(item => item.kind === key && item.slug === key))
    .map(([key, label]) => <Link href={`/${key}`} key={key}>{label}</Link>);
}

export default async function Home() {
  const site = getPublicSite();
  const [home, publishedServices] = await Promise.all([homepage(), publicApi<Page<Entry>>("public/content/services").catch(() => null)]);
  return <>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <PublicNavigation/>
    <main id="main-content" tabIndex={-1}>
      <section className="hero">
        <div className="site-width hero-grid">
          <div className="hero-copy">
            <HeroEntrance>
              <p className="location"><MapPin size={15} aria-hidden="true"/> Akola, Maharashtra</p>
              <h1>{home?.title ?? <>College decisions,<br/><em>made clearer.</em></>}</h1>
              <p className="hero-description">{home?.summary ?? "Personal admission counselling for medical and engineering aspirants. Understand your options, build a shortlist and know what to do next."}</p>
              <div className="action-row"><a className="button" href="#contact">Request counselling <ArrowRight size={18} aria-hidden="true"/></a><Link className="button button-outline" href="/colleges">Explore colleges <ArrowDown size={16} aria-hidden="true"/></Link></div>
            </HeroEntrance>
            <Link className="text-action" href="/neet-college-predictor">NEET UG predictor <ArrowUpRight size={16} aria-hidden="true"/></Link>
          </div>
          <Reveal preset="image" className="hero-visual">
            {home?.image ? <Image src={home.image} alt={home.imageAlt ?? ""} width={800} height={560} preload className="home-approved-image"/> : <div className="guide-sheet">
              <div className="guide-top"><span><Compass size={21} aria-hidden="true"/> Admissions guide</span><GraduationCap size={28} aria-hidden="true"/></div>
              <h2>Find your way forward.</h2>
              <ol>
                <li><span>01</span><div><strong>Choose a pathway</strong><small>Medical, healthcare or engineering</small></div></li>
                <li><span>02</span><div><strong>Explore colleges</strong><small>Location, programme and eligibility</small></div></li>
                <li><span>03</span><div><strong>Plan your next step</strong><small>Documents and counselling rounds</small></div></li>
              </ol>
              <a href="#process" className="text-action">See how counselling works <ArrowUpRight size={17} aria-hidden="true"/></a>
            </div>}
          </Reveal>
        </div>
      </section>

      {home?.content && <section className="site-width section editorial"><h2>About MEGA’S Education</h2><p className="whitespace-pre-wrap">{home.content}</p></section>}

      <section id="pathways" className="site-width section">
        <Reveal><div className="section-heading"><p className="eyebrow">Course pathways</p><h2>Explore what comes next.</h2><p>Start with the field you’re interested in and bring your questions to a counsellor.</p></div></Reveal>
        <div className="pathways">
          <article className="pathway pathway-green"><Stethoscope size={27} aria-hidden="true"/><h3>Medical & healthcare</h3><p>Explore medicine, dentistry, allied health and other healthcare pathways after NEET and relevant entrance exams.</p><p className="pathway-courses">MBBS · BDS · BAMS · BHMS · Nursing · Pharmacy</p><a href="#contact" className="text-action">Ask about medical counselling <ArrowRight size={17} aria-hidden="true"/></a></article>
          <article className="pathway pathway-blue"><Building2 size={27} aria-hidden="true"/><h3>Engineering</h3><p>Explore B.E. and B.Tech options by branch and location, with guidance for JEE and MHT-CET applicants.</p><p className="pathway-courses">Computer Science · IT · AI & Data Science · Core branches</p><a href="#contact" className="text-action">Ask about engineering counselling <ArrowRight size={17} aria-hidden="true"/></a></article>
        </div>
      </section>

      <section id="services" className="section surface-muted">
        <div className="site-width editorial">
          <Reveal><div className="section-heading"><p className="eyebrow">Counselling services</p><h2>Support for the decisions that matter.</h2><p>Start wherever you are in the admissions process.</p><a href="#contact" className="text-action">Talk to a counsellor <ArrowUpRight size={17} aria-hidden="true"/></a><Link href="/services" className="text-action">Browse services →</Link></div></Reveal>
          <div className="service-list">{publishedServices?.items.length ? publishedServices.items.slice(0, 4).map(item => <article key={item.slug}><span className="service-icon"><Compass size={22} aria-hidden="true"/></span><div><h3><Link href={`/services/${item.slug}`}>{item.title}</Link></h3><p>{item.summary}</p></div></article>) : services.map(({ icon: Icon, title, text }) => <article key={title}><span className="service-icon"><Icon size={22} aria-hidden="true"/></span><div><h3>{title}</h3><p>{text}</p></div></article>)}</div>
        </div>
      </section>

      <section id="neet-tools" className="site-width section editorial">
        <Reveal><div className="section-heading"><p className="eyebrow">NEET UG · Historical records</p><h2>From rank to a college shortlist.</h2><p>Enter your rank and preferences, explore college options, then compare and shortlist. Ask a counsellor when you’re ready to discuss your options.</p></div></Reveal>
        <div className="guide-sheet neet-home-guide"><GraduationCap size={27} aria-hidden="true"/><h3>Plan your next admission step</h3><p className="field-hint">Check where official MBBS and BDS allotment records are available.</p><div className="action-row mt-4"><Link className="button" href="/neet-college-predictor">Try the predictor <ArrowRight size={17} aria-hidden="true"/></Link><Link className="button button-outline" href="/medical-colleges">Explore medical colleges</Link></div></div>
      </section>
      <Results/>
      <Suspense fallback={null}><PublishedResources/></Suspense>
      <Suspense fallback={<div className="site-width section"><Skeleton label="Loading college listings and consultancy information"/></div>}><DirectoryContent site={site}/></Suspense>

      <section id="process" className="site-width section editorial">
        <Reveal><div className="section-heading"><p className="eyebrow">How it works</p><h2>From enquiry to a clear next step.</h2><p>Here’s what to expect when you ask for counselling.</p></div></Reveal>
        <ol className="journey-list">{process.map(([title, text], index) => <li key={title}><span>{String(index + 1).padStart(2, "0")}</span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol>
      </section>

      <section id="community" className="surface-muted section">
        <div className="site-width editorial community-band">
          <div className="section-heading"><p className="eyebrow">Student community</p><h2>Learn with other applicants.</h2></div>
          <div><BookOpen size={26} aria-hidden="true"/><p>Ask about guidance and shared resources for NEET, JEE and MHT-CET applicants.</p><a className="text-action" href="#contact">Ask about community access <ArrowRight size={17} aria-hidden="true"/></a></div>
        </div>
      </section>

      <section className="site-width section editorial" id="faq">
        <div className="section-heading"><p className="eyebrow">FAQs</p><h2>Common admissions questions.</h2></div>
        <div className="questions">{faqs.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
      </section>

      <section id="contact" className="contact-section section">
        <div className="site-width editorial">
          <div className="section-heading"><p className="eyebrow">Request counselling</p><h2>Let’s talk through your options.</h2><p>Leave your contact details and share what you’d like help with.</p><span className="location"><MapPin size={17} aria-hidden="true"/> Akola, Maharashtra, India</span></div>
          <Enquiry/>
        </div>
      </section>
    </main>
    <footer className="site-footer">
      <div className="site-width footer-grid">
        <div><Brand inverse/><p>Admissions counselling in Akola, Maharashtra.</p></div>
        <nav aria-label="Explore"><strong>Explore</strong><a href="#pathways">Course pathways</a><a href="#colleges">College directory</a><a href="#results">Student outcomes</a><Link href="/neet-college-predictor">NEET predictor</Link></nav>
        <nav aria-label="Support"><strong>Support</strong><a href="#contact">Request counselling</a><a href="#faq">FAQs</a><Link href="/about">About MEGA’S</Link><Suspense fallback={null}><ApprovedLegalLinks/></Suspense></nav>
        <div><strong>Contact</strong><Suspense><ContactLinks site={site}/></Suspense><a href="#contact">Send an enquiry</a></div>
      </div>
      <div className="site-width footer-bottom">© 2026 MEGA’S Education and Multiple Services Pvt. Ltd.</div>
    </footer>
  </>;
}
