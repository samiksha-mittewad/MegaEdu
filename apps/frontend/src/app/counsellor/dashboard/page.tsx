import { PortalDashboard } from "../../portal-dashboard";

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const section = view === "students" ? "Students" : view === "profile" ? "Account" : "Overview";
  return <PortalDashboard portal="counsellor" counsellorView={section}/>;
}
