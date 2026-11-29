import { PackageGrid, packages } from "@/features/commercial/public-packages";

export const metadata = { title: "Compare counselling packages", robots: { index: false, follow: true } };
export default async function Page({ searchParams }: { searchParams: Promise<{ package?: string | string[] }> }) {
  const raw = (await searchParams).package;
  const selected = [...new Set(Array.isArray(raw) ? raw : raw ? [raw] : [])];
  return <PackageGrid comparing items={selected.length >= 2 && selected.length <= 4 ? (await packages()).filter(item => selected.includes(item.slug)) : []}/>;
}
