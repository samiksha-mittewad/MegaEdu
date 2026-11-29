import Link from "next/link";
import { publicApi } from "@/features/public-site/api";
import { PublicFrame } from "@/features/public-site/frame";

export const metadata = { title: "Student communities | MEGA’S Education" };
export default async function Page() {
  const items = await publicApi<{ slug: string; name: string; category: string | null; description: string | null }[]>("public/communities") ?? [];
  return <PublicFrame title="Student communities" summary="Explore approved student communities and request access through your verified account.">
    {items.length ? <div className="publication-grid">{items.map(group => <article className="publication-card publication-stack" key={group.slug}>
      {group.category && <p className="eyebrow">{group.category}</p>}<h2>{group.name}</h2><p>{group.description}</p>
      <Link className="text-action" href="/student/community">Open student community workspace →</Link>
    </article>)}</div> : <p>No communities are currently listed for public discovery.</p>}
    <Link className="button" href="/student/community">Open student community workspace</Link>
  </PublicFrame>;
}
