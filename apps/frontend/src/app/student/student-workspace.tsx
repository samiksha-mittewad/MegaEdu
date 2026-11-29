import Link from "next/link";
import { ArrowRight, ArrowUpRight, BadgeCheck, BookOpen, GraduationCap, LayoutGrid, LifeBuoy, MessageCircle, UserRound } from "lucide-react";
import { Brand, MobileNavigation } from "../ui/navigation";
import { Logout } from "../portal-logout";
import { PreparationChecklist } from "./preparation-checklist";
import { StudentSubmissions } from "../student-records";

type Props = {
  results?: React.ReactNode;
  neet?: React.ReactNode;
  admissions?: React.ReactNode;
  name: string;
  email: string;
  isProfile: boolean;
  completion: number;
  counsellor?: string;
};

const links = [
  { href: "/student/dashboard", label: "Overview", icon: LayoutGrid },
  { href: "/student/profile", label: "My profile", icon: UserRound },
  { href: "/student/admissions", label: "My admissions", icon: BookOpen },
  { href: "/student/neet", label: "NEET predictor", icon: GraduationCap },
  { href: "/student/results", label: "Results & success stories", icon: GraduationCap },
  { href: "/#services", label: "Counselling services", icon: BookOpen },
];

export function StudentWorkspace({ name, email, isProfile, completion, counsellor, results, neet, admissions }: Props) {
  const displayName = name.trim() || "Student";
  const firstName = displayName.split(/\s+/)[0];
  const initials = displayName.split(/\s+/).slice(0, 2).map(part => part[0].toUpperCase()).join("");
  const current = admissions ? "/student/admissions" : neet ? "/student/neet" : results ? "/student/results" : isProfile ? links[1].href : links[0].href;

  const navigation = links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={current === href ? "page" : undefined}><Icon size={18} aria-hidden="true"/><span>{label}</span></Link>);
  return <div className="student-shell">
    <a className="skip-link" href="#student-content">Skip to workspace</a>
    <aside className="student-rail">
      <Brand/>
      <nav aria-label="Student navigation">{navigation}</nav>
      <div className="student-rail-footer">
        <Link className="student-support" href="/#contact"><LifeBuoy size={18} aria-hidden="true"/> Get support</Link>
        <Logout staff={false}/>
      </div>
    </aside>
    <main className="student-main" id="student-content" tabIndex={-1}>
      <header className="student-top">
        <div className="flex min-w-0 items-center gap-3">
          <MobileNavigation title="Student menu"><nav className="drawer-links" aria-label="Student navigation">{navigation}<Link href="/#contact">Get support</Link><Logout staff={false}/></nav></MobileNavigation>
          <span>Student portal <span aria-hidden="true">/</span> <b>{admissions ? "Admissions" : neet ? "NEET tools" : results ? "Results" : isProfile ? "My profile" : "Overview"}</b></span>
        </div>
        <Link href="/student/profile" aria-label="Open my profile" className="student-avatar">{initials}</Link>
      </header>
      <div className="student-content">
        {admissions ?? neet ?? results ?? (isProfile ? <>
          <div className="student-title"><h1>My profile</h1><p>Your verified student account details.</p></div>
          <section className="student-panel student-account" aria-label="Account details">
            <div className="student-account-head"><span className="student-avatar">{initials}</span><div><h2>{displayName}</h2><p>Student account</p></div></div>
            <dl><dt>Account name</dt><dd>{displayName}</dd><dt>Email address</dt><dd>{email} <span className="student-verified"><BadgeCheck size={15}/> Verified</span></dd></dl>
          </section>
          <StudentSubmissions/>
        </> : <>
          <section className="student-welcome" aria-labelledby="student-welcome-title">
            <div><p className="student-label">Student overview</p><h1 id="student-welcome-title">Welcome, {firstName}.</h1><p>Review your academic details and prepare for your next conversation with a counsellor.</p><Link href="/student/profile" className="button">Review my profile <ArrowRight size={17} aria-hidden="true"/></Link></div>
          </section>
          <div className="student-title"><h2>Your next steps</h2><p>Check your profile and counsellor assignment.</p></div>
          <div className="student-grid">
            <section className="student-panel"><span className="student-icon"><UserRound size={21}/></span><h3>Profile completion</h3><div className="student-progress"><progress value={completion} max={100} aria-label="Profile completion"/><strong>{completion}%</strong></div><Link href="/student/profile">View my profile <ArrowRight size={16}/></Link></section>
            <section className="student-panel"><span className="student-icon student-icon-gold"><MessageCircle size={21}/></span><h3>My counsellor</h3><p>{counsellor ?? "A counsellor hasn’t been assigned yet."}</p><Link href="/#contact">{counsellor ? "Contact support" : "Ask about counselling"} <ArrowRight size={16}/></Link></section>
          </div>
          <section className="student-panel student-guide"><span className="student-icon"><GraduationCap size={21} aria-hidden="true"/></span><div><h3>Plan medical college options</h3><p>Compare your rank with published records and build a local shortlist.</p><div className="action-row"><Link href="/student/neet">Open NEET predictor <ArrowRight size={16} aria-hidden="true"/></Link><Link href="/student/neet/saved">Shortlist</Link><Link href="/student/neet/compare">Compare</Link><Link href="/student/neet/choices">Choice builder</Link></div></div></section>
          <PreparationChecklist account={email}/>
          <section className="student-panel student-guide"><span className="student-icon"><BookOpen size={21}/></span><div><h3>Explore your options</h3><p>Find guidance for medical and engineering admissions.</p></div><Link href="/#services">Explore services <ArrowUpRight size={16}/></Link></section>
        </>)}
      </div>
    </main>
  </div>;
}
