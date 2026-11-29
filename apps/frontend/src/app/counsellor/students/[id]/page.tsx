import { PortalDashboard } from "../../../portal-dashboard";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PortalDashboard portal="counsellor" assignedStudent={(await params).id}/>;
}
