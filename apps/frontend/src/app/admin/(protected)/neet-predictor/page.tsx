import { PortalDashboard } from "@/app/portal-dashboard";
import { AdminNeet } from "@/features/neet/admin";

export const metadata = { title: "NEET Predictor Management | MEGA’S Education" };

export default function Page() {
  return <PortalDashboard portal="admin" neet={<AdminNeet/>}/>;
}
