import Link from "next/link";
import type { ReactNode } from "react";
import { Brand, MobileNavigation } from "../ui/navigation";
import { Logout } from "../portal-logout";

export type DailyWork = {
  metrics: Record<string, number>;
  queue: {
    newEnquiries: { id: string; name: string; createdAt: string }[];
    followUps: { id: string; title: string; dueAt: string; lead: { name: string } }[];
    nextMeetings: { id: string; title: string; startsAt: string }[];
  };
};
const primary = [
  ["/admin/dashboard", "Dashboard", "dashboard"],
  ["/admin/crm", "Enquiries", "Leads"],
  ["/admin/crm?view=students", "Students", "Students"],
  ["/admin/crm?view=admissions", "Admissions", "Applications"],
  ["/admin/crm?view=follow-ups", "Follow-ups", "Follow-ups"],
  ["/admin/crm?view=appointments", "Appointments", "Appointments"],
  ["/admin/commercial", "Plans and payments", "finance"],
  ["/admin/content", "Website content", "editorial"],
  ["/admin/analytics", "Reports", "reports"],
  ["/admin/crm?view=settings", "Team settings", "Staff"],
] as const;
const format = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const local = (value: string) => format.format(new Date(value));

export function AdminWorkspace({ name, email, daily, adminView, finance, announcements, neet, crm, editorial, analytics }: {
  name: string; email: string; daily: DailyWork | null; adminView?: string; finance?: boolean; announcements?: boolean;
  neet?: ReactNode; crm?: ReactNode; editorial?: ReactNode; analytics?: ReactNode;
}) {
  const active = adminView ?? (announcements ? "announcements" : finance ? "finance" : neet ? "cutoffs" : editorial ? "editorial" : analytics ? "reports" : "dashboard");
  const navigation = <>
    {primary.map(([href, label, key]) => <Link key={key} href={href} aria-current={active === key ? "page" : undefined}>{label}</Link>)}
    <Link href="/admin/engagement" aria-current={active === "announcements" ? "page" : undefined}>Announcements and support</Link>
    <Link href="/admin/historical-cutoffs" aria-current={active === "cutoffs" ? "page" : undefined}>Historical cutoff records</Link>
  </>;
  return <div className="admin-shell">
    <a className="skip-link" href="#admin-content">Skip to workspace</a>
    <aside className="admin-rail">
      <Brand/><nav aria-label="Administration">{navigation}</nav>
      <div className="admin-rail-bottom"><Link href="/">Public website</Link><Logout staff/></div>
    </aside>
    <main className="admin-main" id="admin-content" tabIndex={-1}>
      <header className="admin-top"><div className="flex min-w-0 items-center gap-3"><MobileNavigation title="Admin menu"><nav className="drawer-links" aria-label="Administration">{navigation}<Link href="/">Public website</Link><Logout staff/></nav></MobileNavigation>
        <span>Administration</span></div><Link className="admin-avatar" href="/admin/dashboard#admin-account" aria-label={`${(name || "A").slice(0, 1).toUpperCase()} — My account`}>{(name || "A").slice(0, 1).toUpperCase()}</Link></header>
      <div className="admin-content">{analytics ?? editorial ?? crm ?? neet ?? <>
        <section className="admin-hero"><div><h1>Operations overview</h1><p>Welcome, {name || "Administrator"}. Review today’s work and open the queue you need.</p></div>
          <div className="action-row"><Link className="button" href="/admin/crm">Open enquiries</Link><Link className="button button-outline" href="/admin/crm?view=appointments">Manage appointments</Link></div></section>
        {daily && <>
          <section className="admin-summary" aria-labelledby="queue-title">
            <h2 id="queue-title">Daily work queue</h2><p>Dates and times are shown in IST.</p>
            <div className="crm-split my-4">
              <div className="neet-panel"><h3>Due and overdue follow-ups</h3>{daily.queue.followUps.length ? <ul className="space-y-2">{daily.queue.followUps.map(row => <li key={row.id}><b>{row.lead.name}</b> · {row.title} · {local(row.dueAt)}</li>)}</ul> : <p>No follow-ups due.</p>}<Link href="/admin/crm?view=follow-ups">Open follow-up queue</Link></div>
              <div className="neet-panel"><h3>Upcoming appointments</h3>{daily.queue.nextMeetings.length ? <ul className="space-y-2">{daily.queue.nextMeetings.map(row => <li key={row.id}>{row.title} · {local(row.startsAt)}</li>)}</ul> : <p>No upcoming appointments.</p>}<Link href="/admin/crm?view=appointments">Open appointments</Link></div>
              <div className="neet-panel"><h3>New enquiries</h3>{daily.queue.newEnquiries.length ? <ul className="space-y-2">{daily.queue.newEnquiries.map(row => <li key={row.id}>{row.name} · {local(row.createdAt)}</li>)}</ul> : <p>No new enquiries.</p>}<Link href="/admin/crm">Open enquiries</Link></div>
            </div>
          </section>
          <section className="admin-summary" aria-labelledby="overview-title">
            <h2 id="overview-title">Current workload</h2><p>Active students have an open assignment with active staff.</p>
            <div className="admin-metric-grid my-4">{Object.entries(daily.metrics).map(([label, value]) => <article key={label}><h3>{label}</h3><strong>{value.toLocaleString("en-IN")}</strong></article>)}</div>
          </section>
        </>}
        <section id="admin-account" className="admin-account"><div><h2>Signed-in account</h2><p>{name}</p><p>{email}</p></div><Link href="/admin/forgot-password">Reset password</Link></section>
      </>}</div>
    </main>
  </div>;
}
