import type { MetadataRoute } from "next";
import { publicApi, websiteOrigin } from "@/features/public-site/api";
import { pagePath, single, type Kind } from "@/features/public-site/content";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = websiteOrigin();
  if (!origin) return [];
  const base = ["/", "/about", "/services", "/courses", "/colleges", "/admission-guides", "/blogs", "/admission-updates", "/faq",
    "/appointments", "/contact", "/success-stories", "/neet-college-predictor", "/medical-colleges", "/neet-cutoffs"];
  const links = new Map(base.map(path => [path, undefined as string | undefined]));
  try {
    const catalog = await publicApi<{ pages: { kind: Kind; slug: string; publishedAt: string }[]; colleges: { slug: string; updatedAt: string }[] }>("public/sitemap");
    for (const item of catalog?.pages ?? []) {
      if (item.kind !== "colleges" && (!single.has(item.kind) || item.kind === item.slug)) links.set(pagePath(item.kind, item.slug), item.publishedAt);
    }
    for (const item of catalog?.colleges ?? []) links.set("/colleges/" + item.slug, item.updatedAt);
    const results = await publicApi<{ data: { id: string }[] }>("results");
    for (const item of results?.data ?? []) links.set("/success-stories/" + item.id, undefined);
  } catch {}
  return [...links].map(([path, lastModified]) => ({ url: origin + path, lastModified }));
}
