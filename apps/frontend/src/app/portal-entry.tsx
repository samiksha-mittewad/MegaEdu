import Link from "next/link";
import { ArrowLeft, ShieldCheck, Check } from "lucide-react";
import { PortalForm, type Mode } from "./portal-form";
import "./portals.css";
import { Brand } from "./ui/navigation";

export function PortalEntry({ staff = false, mode = "login", token, verified }: { staff?: boolean; mode?: Mode; token?: string; verified?: boolean }) {
  const heading = mode === "register" ? "Create your student account" : mode === "forgot" ? "Recover your account" : mode === "reset" ? "Set a new password" : staff ? "Welcome to the Admin Portal" : "Welcome back";
  const description = mode === "login" ? staff ? "Sign in to securely manage students, counselling operations and admission services." : "Sign in to continue your admission journey." : mode === "forgot" ? "Enter your email to request a secure reset link." : mode === "register" ? "Start your admission journey with MEGA’S Education." : "Choose a password with at least 12 characters.";
  return <main className={staff ? "portal-entry staff-entry" : "portal-entry student-entry"}>
    {!staff && <aside className="student-intro">
      <Brand inverse/>
      <div><p className="auth-aside-heading">Keep your admission plans in one place.</p><p>Use your student account to prepare for counselling and keep track of your progress.</p>
      <ul>{["Update your academic profile", "Submit academic documents privately", "See your assigned counsellor"].map(item => <li key={item}><Check size={17}/>{item}</li>)}</ul></div>
    </aside>}
    <section className="portal-entry-body"><div className="portal-card">
      {staff ? <div className="staff-brand"><Brand/><span>Staff portal</span></div> : <Link className="portal-back" href="/"><ArrowLeft size={16}/> Back to home</Link>}
      <h1>{heading}</h1><p>{description}</p>
      {verified && <p className="portal-success">Sign in to continue setting up your student profile.</p>}
      <PortalForm mode={mode} staff={staff} token={token}/>
      <div className="portal-footer">
        {!staff && mode === "login" && <Link href="/register">Create an account</Link>}
        {mode !== "login" && <Link href={staff ? "/admin/login" : "/login"}>Back to sign in</Link>}
        <Link href="/#contact">{staff ? "Contact administrator" : "Contact support"}</Link>
      </div>
      {staff && <p className="restricted"><ShieldCheck size={16}/> This portal is restricted to authorised MEGA’S Education personnel only.</p>}
    </div></section>
  </main>;
}
