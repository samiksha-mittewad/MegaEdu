import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { Brand, MobileNavigation } from "./ui/navigation";
import { AssignedStudents } from "./ui/assigned-students";
import { Logout } from "./portal-logout";
import { StudentWorkspace } from "./student/student-workspace";
import { AdminWorkspace } from "./admin/admin-workspace";
import "./portals.css";
import { StudentResults } from "./student/student-results";

export type Portal = "student" | "admin" | "counsellor";

export async function PortalDashboard({ portal, profile = false, results = false, neet }: { portal: Portal; profile?: boolean; results?: boolean; neet?: ReactNode }) {
  const cookie = (await headers()).get("cookie") ?? "";
  const login = portal === "student" ? "/login" : "/admin/login";
  const origin = process.env.API_URL ?? "http://127.0.0.1:4000";
  const get = (name: Portal) => fetch(origin + "/api/v1/portal/" + name, { headers: { cookie }, cache: "no-store" });
  const response = await get(portal);
  if (portal === "admin" && response.status === 403 && (await get("counsellor")).ok) redirect("/counsellor/dashboard");
  if (response.status === 401 || response.status === 403) redirect(login);
  if (!response.ok) throw new Error("Portal temporarily unavailable");
  const data: {
    name: string;
    email: string;
    metrics: Record<string, number>;
    enquiries: { id: string; name: string; exam: string | null; status: string; createdAt: string }[];
    assigned: { id: string; student: { firstName: string; lastName: string | null; profileCompletion: number } }[];
    profile: { profileCompletion: number; assignments: { counsellor: { displayName: string } }[] } | null;
  } = await response.json();
  if (portal === "student") return <StudentWorkspace
    name={data.name} email={data.email} isProfile={profile}
    completion={data.profile?.profileCompletion ?? 0}
    counsellor={data.profile?.assignments[0]?.counsellor.displayName}
    neet={neet}
    results={results ? <StudentResults/> : undefined}
  />;
  if (portal === "admin") return <AdminWorkspace name={data.name} email={data.email} metrics={data.metrics} enquiries={data.enquiries} neet={neet}/>;
  const navigation = <><Link href="/counsellor/dashboard" aria-current="page"><LayoutDashboard size={18} aria-hidden="true"/> Overview</Link><Link href="/">Public website</Link><Logout staff/></>;
  return <div className="counsellor-shell">
    <a className="skip-link" href="#counsellor-content">Skip to workspace</a>
    <aside className="counsellor-rail"><Brand/><nav aria-label="Counsellor navigation">{navigation}</nav></aside>
    <main className="counsellor-main" id="counsellor-content" tabIndex={-1}>
      <header className="counsellor-top"><div className="flex items-center gap-3"><MobileNavigation title="Counsellor menu"><nav className="drawer-links" aria-label="Counsellor navigation">{navigation}</nav></MobileNavigation><b>Counsellor workspace</b></div></header>
      <div className="counsellor-content"><h1>Counsellor overview</h1><p>Welcome, {data.name}. Review the students currently assigned to you.</p><div className="mt-5"><AssignedStudents assignments={data.assigned}/></div></div>
    </main>
  </div>;
}
