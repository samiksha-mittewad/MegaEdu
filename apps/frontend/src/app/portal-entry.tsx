import Link from "next/link";
import { ArrowLeft, GraduationCap, ShieldCheck, Check } from "lucide-react";
import { PortalForm, type Mode } from "./portal-form";
import "./portals.css";

export function PortalEntry({ staff = false, mode = "login", token, verified }: { staff?: boolean; mode?: Mode; token?: string; verified?: boolean }) {
  const heading = mode === "register" ? "Create your student account" : mode === "forgot" ? "Recover your account" : mode === "reset" ? "Set a new password" : staff ? "Welcome to the Admin Portal" : "Welcome back";
  const description = mode === "login" ? staff ? "Sign in to securely manage students, counselling operations and admission services." : "Sign in to continue your admission journey." : mode === "forgot" ? "Enter your email to request a secure reset link." : mode === "register" ? "Start your admission journey with MEGA’S Education." : "Choose a password with at least 12 characters.";
  return <main className={staff ? "portal-entry staff-entry" : "portal-entry student-entry"}>
    {!staff && <aside className="student-intro">
      <Link href="/" className="portal-brand"><GraduationCap/> MEGA’S Education</Link>
      <div><h1>Your Future Begins with the Right Guidance.</h1><p>Take the next step towards your dream college with expert admission counselling, personalised guidance and dedicated student support.</p>
      <ul>{["Expert Admission Counselling", "Personalised College Recommendations", "Dedicated Counsellor Support", "Student Community Access"].map(item => <li key={item}><Check size={17}/>{item}</li>)}</ul></div>
    </aside>}
    <section className="portal-entry-body"><div className="portal-card">
      {staff ? <div className="staff-brand"><ShieldCheck/> MEGA’S Education <span>Administration Portal</span></div> : <Link className="portal-back" href="/"><ArrowLeft size={16}/> Back to home</Link>}
      <h2>{heading}</h2><p>{description}</p>
      {verified && <p className="portal-success">Sign in to continue setting up your student profile.</p>}
      <PortalForm mode={mode} staff={staff} token={token}/>
      <div className="portal-footer">
        {!staff && mode === "login" && <a href="/register">Create an account</a>}
        {mode !== "login" && <a href={staff ? "/admin/login" : "/login"}>Back to sign in</a>}
        <Link href="/#contact">{staff ? "Contact administrator" : "Contact support"}</Link>
      </div>
      {staff && <p className="restricted"><ShieldCheck size={16}/> This portal is restricted to authorised MEGA’S Education personnel only.</p>}
    </div></section>
  </main>;
}
