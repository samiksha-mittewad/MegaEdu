export const sections = {
  home: "Homepage", about: "About us", "our-team": "Our team", services: "Counselling services", courses: "Course directory", colleges: "College directory",
  "admission-guides": "Admission guides", blogs: "Education articles", "admission-updates": "Admission updates",
  faq: "Frequently asked questions", "privacy-policy": "Privacy policy", "terms-and-conditions": "Terms and conditions",
  disclaimer: "Disclaimer",
} as const;
export type Kind = keyof typeof sections;
export const single = new Set<string>(["home", "about", "faq", "privacy-policy", "terms-and-conditions", "disclaimer"]);
export type Entry = {
  kind: Kind; slug: string; title: string; summary: string; content: string; subtitle?: string; stream?: string; qualification?: string;
  exam?: string; route?: string; durationMonths?: number; courseId?: string; collegeSlugs?: string[]; affiliation?: string; recognition?: string; annualTuitionPaise?: number;
  source?: string; image?: string; mediaId?: string; imageAlt?: string; seoTitle?: string; seoDescription?: string; order: number;
  publishedAt?: string | null; updatedAt?: string;
};
export type College = { id: string; slug: string; name: string; city: string; state: string; type: string; officialWebsite: string | null; lastVerifiedAt: string; recognition?: string; annualTuitionPaise?: number };
export type Page<T> = { items: T[]; total: number; page: number };
export type Outcome = { id: string; displayName: string; result: string; college: string; course: string; year: number | null; photoPath: string | null };
export function pagePath(kind: Kind, slug: string) {
  if (kind === "home") return "/";
  return single.has(kind) && slug === kind ? "/" + kind : `/${kind}/${slug}`;
}
export function safeLink(value?: string | null) {
  if (!value || !URL.canParse(value)) return undefined;
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return undefined;
  return url.href;
}
