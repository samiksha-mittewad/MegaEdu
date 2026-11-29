import { PortalDashboard } from "@/app/portal-dashboard";
import { EngagementWorkspace } from "@/features/engagement/workspace";

export const metadata = { title: "Engagement and communication | MEGA’S Education" };
export default function Page() { return <PortalDashboard portal="admin" editorial={<EngagementWorkspace role="admin"/>}/>; }
