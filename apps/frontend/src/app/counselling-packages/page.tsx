import { websiteOrigin } from "@/features/public-site/api";
import { PackageGrid, packages } from "@/features/commercial/public-packages";

const origin = websiteOrigin();
export const metadata = { title: "Counselling packages | MEGA’S Education", alternates: origin ? { canonical: origin + "/counselling-packages" } : undefined };
export default async function Page() { return <PackageGrid items={await packages()}/>; }
