import { PortalDashboard } from "@/app/portal-dashboard";
import { AnalyticsWorkspace } from "@/features/analytics/workspace";

export const metadata = { title: "Business intelligence | MEGA’S Education" };

export default function AnalyticsPage() {
  return <PortalDashboard portal="admin" analytics={<AnalyticsWorkspace/>}/>;
}
