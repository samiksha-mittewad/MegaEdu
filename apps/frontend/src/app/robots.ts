import type { MetadataRoute } from "next";
import { websiteOrigin } from "@/features/public-site/api";

export default function robots(): MetadataRoute.Robots {
  const origin = websiteOrigin();
  return { rules: { userAgent: "*", allow: origin ? "/" : undefined, disallow: origin ? ["/admin/", "/student/", "/counsellor/", "/api/", "/login", "/register"] : "/" },
    sitemap: origin ? origin + "/sitemap.xml" : undefined };
}
