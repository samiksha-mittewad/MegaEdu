import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ShieldCheck, LayoutDashboard } from "lucide-react";
import { Logout } from "./portal-logout";
import { StudentWorkspace } from "./student/student-workspace";
import { AdminWorkspace } from "./admin/admin-workspace";
import "./portals.css";
import { StudentResults } from "./student/student-results";

export type Portal = "student" | "admin" | "counsellor";

export async function PortalDashboard({ portal, profile = false, results = false }: { portal: Portal; profile?: boolean; results?: boolean }) {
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
    results={results ? <StudentResults/> : undefined}
  />;
  if (portal === "admin") return <AdminWorkspace name={data.name} email={data.email} metrics={data.metrics} enquiries={data.enquiries}/>;
  const name = "Counsellor workspace";
  return <main className={"portal-workspace " + portal + "-workspace"}>
    <aside className="portal-sidebar"><strong className="portal-brand"><ShieldCheck size={22}/> {name}</strong><nav aria-label={name}>
      <a href={`/${portal}/dashboard`} className="portal-brand"><LayoutDashboard size={17}/> Dashboard</a>
      <Logout staff/>
    </nav></aside>
    <section className="portal-main">
      <p>{name}</p><h1>{name} dashboard</h1>
      <section className="mt-6"><h2 className="text-xl font-bold">Assigned students</h2>
        {data.assigned.length ? <div className="portal-metrics">{data.assigned.map(({ id, student }) =>
          <article key={id}><b>{student.firstName} {student.lastName}</b><p>Profile {student.profileCompletion}% complete</p></article>
        )}</div> : <p className="mt-2">You have no active student assignments.</p>}
      </section>
    </section>
  </main>;
}
