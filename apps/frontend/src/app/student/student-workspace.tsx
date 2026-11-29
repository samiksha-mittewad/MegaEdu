import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, BadgeCheck, BookOpen, GraduationCap, LayoutGrid, LifeBuoy, MessageCircle, UserRound } from "lucide-react";
import { Logout } from "../portal-logout";
import "./student-workspace.css";
import { PreparationChecklist } from "./preparation-checklist";
import "./student-brand.css";
import { StudentSubmissions } from "../student-records";

type Props = {
  results?: React.ReactNode;
  name: string;
  email: string;
  isProfile: boolean;
  completion: number;
  counsellor?: string;
};

const links = [
  { href: "/student/dashboard", label: "Overview", icon: LayoutGrid },
  { href: "/student/profile", label: "My profile", icon: UserRound },
  { href: "/student/results", label: "Results & success stories", icon: GraduationCap },
  { href: "/#services", label: "Counselling services", icon: BookOpen },
];

export function StudentWorkspace({ name, email, isProfile, completion, counsellor, results }: Props) {
  const displayName = name.trim() || "Student";
  const firstName = displayName.split(/\s+/)[0];
  const initials = displayName.split(/\s+/).slice(0, 2).map(part => part[0].toUpperCase()).join("");
  const current = results ? "/student/results" : isProfile ? links[1].href : links[0].href;

  return <div className="student-shell">
    <aside className="student-rail">
      <Link href="/" className="student-brand"><span className="student-lettermark">M</span><div>MEGA’S<small>EDUCATION</small></div></Link>
      <nav aria-label="Student navigation">
        {links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={current === href ? "page" : undefined}><Icon size={18}/><span>{label}</span></Link>)}
      </nav>
      <div className="student-rail-footer">
        <Link className="student-support" href="/#contact"><LifeBuoy size={18}/> Get support <ArrowUpRight size={14}/></Link>
        <Logout staff={false}/>
      </div>
    </aside>
    <main className="student-main">
      <header className="student-top"><span>Student portal <span aria-hidden="true">/</span> <b>{results ? "Results & success stories" : isProfile ? "My profile" : "Overview"}</b></span><Link href="/student/profile" aria-label="Open my profile" className="student-avatar">{initials}</Link></header>
      <div className="student-content">
        {results ?? (isProfile ? <>
          <div className="student-title"><h1>My profile</h1><p>Your verified student account details.</p></div>
          <section className="student-panel student-account" aria-label="Account details">
            <div className="student-account-head"><span className="student-avatar">{initials}</span><div><h2>{displayName}</h2><p>Student account</p></div></div>
            <dl><dt>Account name</dt><dd>{displayName}</dd><dt>Email address</dt><dd>{email} <span className="student-verified"><BadgeCheck size={15}/> Verified</span></dd></dl>
          </section>
          <StudentSubmissions/>
        </> : <>
          <section className="student-welcome" aria-labelledby="student-welcome-title">
            <div><p className="student-label">PERSONAL GUIDANCE. CLEAR DECISIONS.</p><h1 id="student-welcome-title">Your next chapter,<br/><em>{firstName}.</em></h1><p>Your admission journey starts with a clear plan. Review your details, prepare your questions and connect with a counsellor.</p><Link href="/#contact" className="student-primary">Book counselling <ArrowRight size={17}/></Link></div>
            <div className="student-plan-art"><div className="student-plan-orbit" aria-hidden="true"/><div className="student-plan-card"><span className="student-icon"><GraduationCap size={30}/></span><div><b>Your admission plan</b><small>Built around you</small></div><BadgeCheck size={23}/></div><Link href="/student/profile" className="student-plan-next"><span className="student-icon"><UserRound size={22}/></span><div><small>START WITH YOUR PROFILE</small><b>Review your details</b></div><ArrowDownRight size={20}/></Link></div>
          </section>
          <div className="student-title"><h2>Your next steps</h2><p>Check your profile and counsellor assignment.</p></div>
          <div className="student-grid">
            <section className="student-panel"><span className="student-icon"><UserRound size={21}/></span><h3>Profile completion</h3><div className="student-progress"><progress value={completion} max={100} aria-label="Profile completion"/><strong>{completion}%</strong></div><Link href="/student/profile">View my profile <ArrowRight size={16}/></Link></section>
            <section className="student-panel"><span className="student-icon student-icon-gold"><MessageCircle size={21}/></span><h3>My counsellor</h3><p>{counsellor ?? "A counsellor hasn’t been assigned yet."}</p><Link href="/#contact">{counsellor ? "Contact support" : "Ask about counselling"} <ArrowRight size={16}/></Link></section>
          </div>
          <PreparationChecklist account={email}/>
          <section className="student-panel student-guide"><span className="student-icon"><BookOpen size={21}/></span><div><h3>Explore your options</h3><p>Find guidance for medical and engineering admissions.</p></div><Link href="/#services">Explore services <ArrowUpRight size={16}/></Link></section>
        </>)}
      </div>
    </main>
  </div>;
}
