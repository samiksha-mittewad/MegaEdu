import { PortalDashboard } from "@/app/portal-dashboard";
import { PublicationAdmin } from "@/features/neet/publication-admin";

export const metadata = { title: "NEET Predictor Management | MEGA’S Education" };

export default function Page() {
  return <PortalDashboard portal="admin" neet={<PublicationAdmin/>}/>;
}
