import { PortalDashboard } from "@/app/portal-dashboard";
export const metadata = { title: "Admissions CRM | MEGA’S Education" };
const views = { students: "Students", admissions: "Applications", "follow-ups": "Follow-ups", appointments: "Appointments", settings: "Staff" } as const;
export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const active = view && Object.hasOwn(views, view) ? views[view as keyof typeof views] : "Leads";
  return <PortalDashboard portal="admin" crm adminView={active}/>;
}
