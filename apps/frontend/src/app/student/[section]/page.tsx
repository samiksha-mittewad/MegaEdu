import { notFound } from "next/navigation";
import { PortalDashboard } from "../../portal-dashboard";

const sections = ["community", "packages", "colleges", "shortlist", "choices", "documents", "guidance", "calendar", "notifications", "resources", "settings"] as const;
export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const current = sections.find(value => value === section);
  if (!current) notFound();
  return <PortalDashboard portal="student" studentSection={current}/>;
}
