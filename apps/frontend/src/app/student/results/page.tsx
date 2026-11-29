import { PortalDashboard } from "../../portal-dashboard";

export const metadata = { title: "Student results | MEGA’S Education", robots: { index: false, follow: false } };

export default function Page() {
  return <PortalDashboard portal="student" results/>;
}
