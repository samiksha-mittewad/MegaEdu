import { PortalDashboard } from "@/app/portal-dashboard";
import { EngagementWorkspace } from "@/features/engagement/workspace";

export const metadata = { title: "Announcements and support | MEGA’S Education" };
export default function Page() { return <PortalDashboard portal="admin" announcements editorial={<EngagementWorkspace role="admin"/>}/>; }
