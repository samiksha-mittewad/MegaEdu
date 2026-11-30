import { PortalDashboard } from "@/app/portal-dashboard";
import { ContentWorkspace } from "@/features/public-site/content-workspace";

export const metadata = { title: "Website content | MEGA’S Education", robots: { index: false, follow: false } };
export default function Page() { return <PortalDashboard portal="admin" editorial={<ContentWorkspace/>}/>; }
