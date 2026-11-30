import { EngagementWorkspace } from "@/features/engagement/workspace";
import { CommercialWorkspace } from "@/features/commercial/workspace";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { Brand, MobileNavigation } from "./ui/navigation";
import { CounsellorWorkspace } from "@/features/counsellor/workspace";
import { Logout } from "./portal-logout";
import { StudentWorkspace } from "./student/student-workspace";
import { AdminWorkspace, type DailyWork } from "./admin/admin-workspace";
import "./portals.css";
import { CrmWorkspace } from "@/features/crm/workspace";
import { type Section } from "@/features/student-portal/workspace";
import { StudentResults } from "./student/student-results";

export type Portal = "student" | "admin" | "counsellor";

export async function PortalDashboard({ portal, profile = false, results = false, neet, crm = false, studentSection, assignedStudent, editorial, finance = false, communications = false, analytics, counsellorView = "Overview", crmView = "Leads", adminView = "Leads", announcements = false }: { portal: Portal; profile?: boolean; results?: boolean; neet?: ReactNode; crm?: boolean; studentSection?: Section; assignedStudent?: string; editorial?: ReactNode; finance?: boolean; communications?: boolean; analytics?: ReactNode; counsellorView?: "Overview" | "Students" | "Account"; crmView?: "Leads" | "Follow-ups" | "Appointments"; announcements?: boolean; adminView?: "Leads" | "Students" | "Applications" | "Follow-ups" | "Appointments" | "Staff" }) {
  const cookie = (await headers()).get("cookie") ?? "";
  const login = portal === "student" ? "/login" : "/admin/login";
  const origin = process.env.API_URL ?? "http://127.0.0.1:4000";
  const daily = portal === "admin" && !neet && !editorial && !analytics && !crm && !finance;
  const get = (name: Portal) => fetch(origin + "/api/v1/portal/" + name + (name === "admin" && daily ? "?dashboard=1" : ""), { headers: { cookie }, cache: "no-store" });
  const response = await get(portal);
  if (portal === "admin" && response.status === 403 && (await get("counsellor")).ok) redirect("/counsellor/dashboard");
  if (response.status === 401 || response.status === 403) redirect(login);
  if (!response.ok) throw new Error("Portal temporarily unavailable");
  const data: {
    name: string;
    email: string;
    role: string;
    daily: DailyWork | null;
  } = await response.json();
  if (portal === "student") return <StudentWorkspace
    name={data.name}
    email={data.email}
    section={studentSection ?? (profile ? "profile" : crm ? "admissions" : "dashboard")}
    neet={neet}
    results={results ? <StudentResults/> : undefined}
  />;
  if (portal === "admin") return <AdminWorkspace name={data.name} email={data.email} daily={data.daily} announcements={announcements} adminView={crm ? adminView : undefined} finance={finance} neet={neet} analytics={analytics} editorial={finance ? <CommercialWorkspace role="admin" superAdmin={data.role === "SUPER_ADMIN"}/> : editorial} crm={crm ? <CrmWorkspace key={adminView} portal="admin" initialView={adminView} superAdmin={data.role==="SUPER_ADMIN"}/> : undefined}/>;
  const active = assignedStudent ? "students" : communications ? "messages" : crm ? crmView : counsellorView;
  const navigation = <>
    <Link href="/counsellor/dashboard" aria-current={active === "Overview" ? "page" : undefined}><LayoutDashboard size={18} aria-hidden="true"/> Dashboard</Link>
    <Link href="/counsellor/dashboard?view=students" aria-current={active === "Students" || active === "students" ? "page" : undefined}>My students</Link>
    <Link href="/counsellor/crm" aria-current={active === "Leads" ? "page" : undefined}>Enquiries</Link>
    <Link href="/counsellor/crm?view=follow-ups" aria-current={active === "Follow-ups" ? "page" : undefined}>Follow-ups</Link>
    <Link href="/counsellor/crm?view=appointments" aria-current={active === "Appointments" ? "page" : undefined}>Appointments</Link>
    <Link href="/counsellor/dashboard?view=profile" aria-current={active === "Account" ? "page" : undefined}>Profile</Link>
    <Link href="/counsellor/communications" aria-current={communications ? "page" : undefined}>Messages</Link>
    <Link href="/">Public website</Link><Logout staff/>
  </>;
  return <div className="counsellor-shell">
    <a className="skip-link" href="#counsellor-content">Skip to workspace</a>
    <aside className="counsellor-rail"><Brand/><nav aria-label="Counsellor navigation">{navigation}</nav></aside>
    <main className="counsellor-main" id="counsellor-content" tabIndex={-1}>
      <header className="counsellor-top"><div className="flex items-center gap-3"><MobileNavigation title="Counsellor menu"><nav className="drawer-links" aria-label="Counsellor navigation">{navigation}</nav></MobileNavigation><b>Counsellor workspace</b></div></header>
      <div className="counsellor-content">{communications ? <EngagementWorkspace role="counsellor"/> : crm ? <CrmWorkspace key={crmView} portal="counsellor" initialView={crmView}/> : <CounsellorWorkspace key={counsellorView} studentId={assignedStudent} initialView={counsellorView}/>}</div>
    </main>
  </div>;
}
