import { PortalDashboard } from "@/app/portal-dashboard";
export const metadata = { title: "Counselling Queue | MEGA’S Education" };
export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const section = view === "follow-ups" ? "Follow-ups" : view === "appointments" ? "Appointments" : "Leads";
  return <PortalDashboard portal="counsellor" crm crmView={section}/>;
}
