import Link from "next/link";
import { notFound } from "next/navigation";
import { websiteOrigin } from "@/features/public-site/api";
import { PublicFrame } from "@/features/public-site/frame";
import { PackageFacts, packages } from "@/features/commercial/public-packages";

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const pack = (await packages()).find(item => item.slug === slug);
  if (!pack) return {};
  const origin = websiteOrigin();
  return { title: pack.name + " | MEGA’S Education", description: pack.shortDescription,
    alternates: origin ? { canonical: `${origin}/counselling-packages/${slug}` } : undefined };
}
export default async function Page({ params }: Props) {
  const { slug } = await params;
  const pack = (await packages()).find(item => item.slug === slug);
  if (!pack) notFound();
  return <PublicFrame title={pack.name} summary={pack.shortDescription} parent={{ label: "Counselling packages", href: "/counselling-packages" }}>
    <p className="publication-copy">{pack.description}</p><PackageFacts item={pack}/>
    {pack.appointmentBenefits && <p className="publication-copy">{pack.appointmentBenefits}</p>}
    {pack.exclusions && <section><h2>Excluded services</h2><p className="publication-copy">{pack.exclusions}</p></section>}
    {pack.eligibility && <section><h2>Eligibility</h2><p className="publication-copy">{pack.eligibility}</p></section>}
    <section><h2>Terms</h2><p className="publication-copy">{pack.terms}</p><p>Terms version {pack.termsVersion}</p></section>
    <div className="publication-actions"><Link href={`/appointments?package=${pack.slug}`} className="button">Request enrolment</Link><Link href="/contact">Ask a question</Link></div>
  </PublicFrame>;
}
