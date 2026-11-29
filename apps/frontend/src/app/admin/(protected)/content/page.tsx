import { PortalDashboard } from "@/app/portal-dashboard";
import { PublicationEditor } from "@/features/public-site/editor";

export const metadata = { title: "Website content | MEGA’S Education", robots: { index: false, follow: false } };
export default function Page() { return <PortalDashboard portal="admin" editorial={<PublicationEditor/>}/>; }
