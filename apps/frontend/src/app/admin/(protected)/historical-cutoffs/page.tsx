import { PortalDashboard } from "@/app/portal-dashboard";
import { PublicationAdmin } from "@/features/neet/publication-admin";

export const metadata = { title: "Historical Cutoff Records | MEGA’S Education" };

export default function Page() {
  return <PortalDashboard portal="admin" neet={<PublicationAdmin/>}/>;
}
