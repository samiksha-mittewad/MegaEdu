"use client";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";

export type Mode = "login" | "register" | "forgot" | "reset";
export function PortalForm({ staff, mode, token }: { staff: boolean; mode: Mode; token?: string }) {
  const [show, setShow] = useState(false);
  const [otp, setOtp] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const prefix = staff ? "/admin" : "";
  const api = "/api/auth/" + (staff ? "staff" : "student");
  async function post(path: string, body: object) {
    const response = await fetch(api + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.message || "This request couldn’t be completed.");
    return result ?? {};
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setSuccess(false);
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? "");
    const email = value("email").trim().toLowerCase();
    const password = value("password");
    try {
      if (otp) {
        await post("/two-factor/verify-otp", { code: value("code"), trustDevice: false });
        // Reload server-rendered portal content with the new session cookie.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/admin/dashboard");
      } else if (mode === "login") {
        const result = await post("/sign-in/email", { email, password, rememberMe: fields.has("remember") });
        if (result.twoFactorRedirect) {
          setOtp(true);
          await post("/two-factor/send-otp", {});
        } else window.location.assign(staff ? "/admin/dashboard" : "/student/dashboard");
      } else if (mode === "register") {
        if (password !== value("confirm")) throw new Error("The passwords must match.");
        await post("/sign-up/email", { name: value("name").trim(), email, mobile: value("mobile"), password, consent: fields.has("consent"), callbackURL: "/login?verified=1" });
        setSuccess(true);
        setMessage(process.env.NODE_ENV === "development"
          ? "Open the local Mailpit inbox below, find your verification email, and click its link before signing in."
          : "Check your email for a verification link. Verify your address before signing in.");
      } else if (mode === "forgot") {
        await post("/request-password-reset", { email, redirectTo: prefix + "/reset-password" });
        setSuccess(true);
        setMessage("If this address is eligible, a reset link will arrive by email.");
      } else {
        if (!token) throw new Error("This reset link is missing or expired.");
        if (password !== value("confirm")) throw new Error("The passwords must match.");
        await post("/reset-password", { token, newPassword: password });
        window.location.assign(prefix + "/login");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Please try again.");
    } finally { setBusy(false); }
  }
  const action = otp ? "Verify and sign in" : mode === "login" ? (staff ? "Secure sign in" : "Sign in") : mode === "register" ? "Create account" : mode === "forgot" ? "Send reset link" : "Reset password";
  return <form className="portal-form" onSubmit={submit}>
    {otp ? <label>Email verification code<input autoFocus className="otp-field" name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" value={code} onChange={event => setCode(event.target.value.replace(/[^0-9]/g, "").slice(0, 6))} aria-describedby="otp-hint" required/><span className="field-hint" id="otp-hint">Enter or paste the six-digit code sent to your staff email.</span></label> : <>
      {mode === "register" && <label>Full name<input name="name" autoComplete="name" required maxLength={100}/></label>}
      {mode !== "reset" && <label>{staff ? "Official staff email" : "Email address"}<input name="email" type="email" autoComplete="email" required/></label>}
      {mode === "register" && <label>Mobile number<input name="mobile" type="tel" autoComplete="tel" required/></label>}
      {mode !== "forgot" && <label>Password<span className="portal-password"><input name="password" type={show ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? undefined : 12} maxLength={128} required/><button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)}>{show ? <EyeOff size={19}/> : <Eye size={19}/>}</button></span></label>}
      {(mode === "register" || mode === "reset") && <label>Confirm password<input name="confirm" type={show ? "text" : "password"} autoComplete="new-password" required/></label>}
      {mode === "login" && <div className="portal-options"><label><input name="remember" type="checkbox"/> Remember me</label><a href={prefix + "/forgot-password"}>Forgot password?</a></div>}
      {mode === "register" && <label className="portal-consent"><input name="consent" type="checkbox" required/> I consent to the use of my details for account administration and counselling.</label>}
    </>}
    <button className="button portal-submit" disabled={busy || (mode === "register" && success)}>{busy ? "Please wait…" : action}</button>
    {otp && <button type="button" disabled={busy} onClick={async () => {
      setBusy(true);
      try { await post("/two-factor/send-otp", {}); setSuccess(true); setMessage("A new code was sent."); }
      catch { setSuccess(false); setMessage("Couldn’t resend the code. Try again shortly."); }
      finally { setBusy(false); }
    }}>Resend code</button>}
    {message && <p className={success ? "portal-success" : "portal-error"} data-tone={success ? "success" : "error"} role={success ? "status" : "alert"}>{message}</p>}
    {mode === "register" && success && process.env.NODE_ENV === "development" &&
      <a className="textButton" href="http://localhost:8025/" target="_blank" rel="noreferrer">Open local email inbox ↗</a>}
  </form>;
}
