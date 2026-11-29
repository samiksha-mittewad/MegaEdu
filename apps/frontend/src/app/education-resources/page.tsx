import Link from "next/link";
import { publicApi } from "@/features/public-site/api";
import { PublicFrame } from "@/features/public-site/frame";
import type { Resource } from "@/features/engagement/client";

type Props = { searchParams: Promise<{ q?: string; page?: string }> };
export async function generateMetadata({ searchParams }: Props) {
  const query = await searchParams;
  return { title: "Educational resources | MEGA’S Education", robots: Object.keys(query).length ? { index: false, follow: true } : undefined };
}
export default async function Page({ searchParams }: Props) {
  const input = await searchParams;
  const q = typeof input.q === "string" ? input.q.trim().slice(0, 100) : "";
  const page = typeof input.page === "string" && /^[1-9][0-9]{0,3}$/.test(input.page) && Number(input.page) <= 2000 ? Number(input.page) : 1;
  const params = (number: number) => new URLSearchParams({ q, page: String(number) }).toString();
  const rows = await publicApi<Resource[]>("public/education-resources?" + params(page)) ?? [];
  return <PublicFrame title="Educational resources" summary="Browse educational material approved for public access.">
    <form action="/education-resources" method="get" className="publication-search publication-actions">
      <label className="field-label">Search title, category or topic<input className="field" name="q" maxLength={100} defaultValue={q} type="search"/></label>
      <button className="button">Search resources</button>
    </form>
    {!rows.length && <p>No public resources match this view.</p>}
    <div className="publication-grid">{rows.map(row => <article className="publication-card publication-stack" key={row.id}>
      <p className="eyebrow">{row.category}</p><h2>{row.title}</h2><p>{row.summary}</p>
      <Link className="text-action" href={`/education-resources/${row.id}`}>View resource →</Link>
    </article>)}</div>
    {(page > 1 || rows.length === 20) && <nav className="publication-actions" aria-label="Resource pages">
      {page > 1 && <Link href={`/education-resources?${params(page - 1)}`}>Previous</Link>}
      <span>Page {page}</span>{rows.length === 20 && page < 2000 && <Link href={`/education-resources?${params(page + 1)}`}>Next</Link>}
    </nav>}
  </PublicFrame>;
}
