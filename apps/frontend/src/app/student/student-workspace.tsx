import type { ReactNode } from "react";
import Link from "next/link";
import { Bell, BookOpen, CalendarDays, Compass, FileText, GraduationCap, LayoutGrid, LifeBuoy, ListOrdered, MessageCircle, Settings, Star, UserRound } from "lucide-react";
import { Brand, MobileNavigation } from "../ui/navigation";
import { PreparationChecklist } from "./preparation-checklist";
import { Logout } from "../portal-logout";
import { AdmissionWorkspace, NotificationLink, type Section } from "@/features/student-portal/workspace";
import "./journey.css";

const groups = [
  { title: "Workspace", links: [
    { key: "dashboard", label: "Home", icon: LayoutGrid },
    { key: "profile", label: "My profile", icon: UserRound },
    { key: "admissions", label: "My admission", icon: GraduationCap },
    { key: "documents", label: "My documents", icon: FileText },
  ] },
  { title: "College planning", links: [
    { key: "colleges", label: "Explore colleges", icon: Compass },
    { key: "shortlist", label: "Shortlist", icon: Star },
    { key: "choices", label: "Choice lists", icon: ListOrdered },
    { key: "neet", label: "College guidance", icon: GraduationCap },
  ] },
  { title: "Guidance", links: [
    { key: "guidance", label: "My counsellor", icon: MessageCircle },
    { key: "calendar", label: "Appointments", icon: CalendarDays },
    { key: "notifications", label: "Notifications", icon: Bell },
    { key: "packages", label: "My packages", icon: BookOpen },
    { key: "community", label: "Updates and messages", icon: BookOpen },
    { key: "resources", label: "Resources", icon: BookOpen },
  ] },
  { title: "More", links: [
    { key: "settings", label: "Account settings", icon: Settings },
    { key: "results", label: "Results & success stories", icon: GraduationCap },
  ] },
];

export function StudentWorkspace({ name, email, section, neet, results }: { name: string; email: string; section: Section; neet?: ReactNode; results?: ReactNode }) {
  const current = neet ? "neet" : results ? "results" : section;
  const title = groups.flatMap(group => group.links).find(link => link.key === current)?.label;
  const initials = (name.trim() || "Student").split(/\s+/).slice(0, 2).map(part => part[0].toUpperCase()).join("");
  const navigation = groups.map(group => {
    const links = group.links.map(({ key, label, icon: Icon }) => <Link key={key} href={`/student/${key}`} aria-current={current === key ? "page" : undefined}><Icon size={18} aria-hidden="true"/><span>{label}</span></Link>);
    return group.title === "College planning" || group.title === "More" ?
      <details className="journey-nav-group" key={group.title} open={group.links.some(link => link.key === current) || undefined}><summary>{group.title}</summary>{links}</details> :
      <div className="journey-nav-group" key={group.title}><p>{group.title}</p>{links}</div>;
  });
  return <div className="student-shell">
    <a className="skip-link" href="#student-content">Skip to workspace</a>
    <aside className="student-rail">
      <Brand/>
      <nav aria-label="Student navigation">{navigation}</nav>
      <div className="student-rail-footer">
        <Link className="student-support" href="/student/guidance"><LifeBuoy size={18} aria-hidden="true"/> Get support</Link>
        <Logout staff={false}/>
      </div>
    </aside>
    <main className="student-main" id="student-content" tabIndex={-1}>
      <header className="student-top">
        <div className="flex min-w-0 items-center gap-3">
          <MobileNavigation title="Student menu"><nav className="drawer-links" aria-label="Student navigation">{navigation}<Logout staff={false}/></nav></MobileNavigation>
          <span><b>{title}</b></span>
        </div>
        <div className="journey-actions"><NotificationLink/>
          <Link href="/student/profile" aria-label={`${initials} — My profile`} className="student-avatar">{initials}</Link></div>
      </header>
      <div className="student-content">{neet ?? results ?? <AdmissionWorkspace section={section} name={name}/>}
        {!neet && !results && section === "calendar" && <PreparationChecklist account={email}/>}
      </div>
    </main>
  </div>;
}
