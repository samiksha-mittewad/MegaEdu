import { notFound } from "next/navigation";
import { publicApi } from "@/features/public-site/api";
import { PublicFrame } from "@/features/public-site/frame";
import { local, safeLink, type Resource } from "@/features/engagement/client";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const key = (await params).id;
  if (!/^[a-zA-Z0-9-]{1,100}$/.test(key)) notFound();
  const resource = await publicApi<Resource>("public/education-resources/" + key);
  if (!resource) notFound();
  return <PublicFrame title={resource.title} parent={{ href: "/education-resources", label: "Educational resources" }} summary={resource.category}>
    <p className="publication-copy">{resource.summary}</p>
    {resource.approvedAt && <p>Reviewed {local(resource.approvedAt)}</p>}
    <a href={safeLink(resource.sourceUrl)} className="text-action">Open approved source →</a>
  </PublicFrame>;
}
