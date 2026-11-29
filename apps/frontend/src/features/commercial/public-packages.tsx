import Link from "next/link";
import { publicApi } from "@/features/public-site/api";
import { PublicFrame } from "@/features/public-site/frame";
import { inr, type Package } from "./client";

export const packages = () => publicApi<Package[]>("public/packages").then(items => items ?? []);

export function PackageFacts({ item }: { item: Package }) {
  return <div className="publication-stack">
    <dl><dt>Approved package price</dt><dd>{item.pricePaise ? inr(item.pricePaise) : "Free"}</dd>
      <dt>Validity after start</dt><dd>{item.validityDays} days</dd>
      <dt>Included counselling sessions</dt><dd>{item.sessions ?? "Unlimited"}</dd>
      <dt>Streams</dt><dd>{item.stream}{item.year ? ` · ${item.year}` : ""}</dd></dl>
    {!!item.benefits.length && <div><h3>Included services</h3><ul>{item.benefits.map(benefit => <li key={benefit.key}>{benefit.name} · {benefit.quantity ?? "Unlimited"} {benefit.unit}{benefit.description && <p>{benefit.description}</p>}</li>)}</ul></div>}
  </div>;
}
export function PackageGrid({ items, comparing = false }: { items: Package[]; comparing?: boolean }) {
  return <PublicFrame title={comparing ? "Compare counselling packages" : "Counselling packages"} parent={comparing ? { href: "/counselling-packages", label: "Counselling packages" } : undefined}
    summary="Review approved services, session allowances and package terms before requesting enrolment.">
    {!items.length && <p>{comparing ? "Choose two to four published packages to compare." : "There are no published packages yet."}</p>}
    {!comparing && !!items.length && <form id="compare-packages" className="publication-actions" method="get" action="/counselling-packages/compare">
      <button className="button button-outline">Compare selected packages</button><span>Choose two to four packages.</span></form>}
    <div className="publication-grid">{items.map(item => <article className="publication-card publication-stack" key={item.slug}>
      <p className="eyebrow">{item.category}</p><h2><Link href={`/counselling-packages/${item.slug}`}>{item.name}</Link></h2><p>{item.shortDescription}</p>
      <PackageFacts item={item}/>
      {comparing && item.exclusions && <p>Excluded: {item.exclusions}</p>}
      {!comparing && <label className="neet-check"><input name="package" type="checkbox" value={item.slug} form="compare-packages"/>Compare {item.name}</label>}
    </article>)}</div>
    <div className="publication-actions"><Link href="/appointments" className="button">Request counselling</Link>{comparing && <Link href="/counselling-packages">Back to packages</Link>}</div>
  </PublicFrame>;
}
