"use client";
import { useState, type FormEvent } from "react";
import { request } from "./client";

const steps: readonly (readonly [string, readonly (readonly [string, string])[]])[] = [
  ["About you", [["firstName", "First name"], ["lastName", "Last name"], ["city", "City"], ["state", "State"], ["language", "Preferred language"]]],
  ["Academic background", [["education", "Education level"], ["qualification", "Qualification"], ["board", "Board or university"], ["passingYear", "Passing year"], ["stream", "Academic stream"]]],
  ["Examinations", [["examName", "Exam (e.g. NEET UG, JEE Main, MHT-CET)"], ["examYear", "Examination year"], ["rank", "Rank"], ["marksPercent", "Marks percentage"]]],
  ["Admission preferences", [["courses", "Interested courses"], ["states", "Preferred states, separated by commas"], ["cities", "Preferred cities, separated by commas"], ["ownership", "Preferred college types, separated by commas"], ["budgetPaise", "Annual tuition budget (₹)"], ["admissionYear", "Admission year"]]],
  ["Guidance preferences", []],
  ["Review and finish", []],
] as const;

type Values = Record<string, string | number | boolean | null>;
export type ProfileResponse = { name: string; email: string; profile: { firstName: string; lastName: string | null; city: string | null; state: string | null; examName: string | null; marksPercent: number | null; onboardingCompletedAt: string | null; portalDraft: Values | null } | null };
export function ProfileForm({ initial, refresh }: { initial: ProfileResponse; refresh: () => void }) {
  const { profile } = initial;
  const [values, setValues] = useState<Values>({
    firstName: profile?.firstName ?? initial.name, lastName: profile?.lastName ?? "",
    city: profile?.city ?? "", state: profile?.state ?? "", examName: profile?.examName ?? "",
    marksPercent: profile?.marksPercent ?? null, ...profile?.portalDraft,
  });
  const [step, setStep] = useState(profile?.onboardingCompletedAt ? 0 : Number(profile?.portalDraft?.step ?? 0));
  const [complete, setComplete] = useState(Boolean(profile?.onboardingCompletedAt));
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const update = (key: string, value: Values[string]) => setValues(previous => ({ ...previous, [key]: value }));
  async function store(event: FormEvent<HTMLFormElement>, finish: boolean) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    const next = Math.min(5, step + 1);
    const draft = Object.fromEntries(steps.slice(0, 4).flatMap(([, fields]) => fields)
      .map(([key]) => key).filter(key => !["firstName", "lastName", "city", "state", "examName", "marksPercent"].includes(key))
      .map(key => [key, values[key] ?? (["rank", "budgetPaise"].includes(key) ? null : "")]));
    try {
      await request("/profile", "PUT", {
        firstName: values.firstName, lastName: values.lastName ?? "", city: values.city ?? "", state: values.state ?? "",
        examName: values.examName ?? "", marksPercent: values.marksPercent ?? null,
        draft: { ...draft, step: finish ? 0 : next, guidance: Boolean(values.guidance), channel: values.channel ?? "" }, complete: finish, consent: finish ? true : undefined,
      });
      if (finish) { setComplete(true); setStatus("Profile saved. Your admission workspace is ready."); refresh(); }
      else { setStep(next); setStatus("Draft saved."); }
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="student-panel journey-stack">
    <div><p className="student-label">{complete ? "Student profile" : "Your onboarding"}</p>
      <h2>{steps[step][0]}</h2><p>Email verified · {initial.email}</p></div>
    <progress value={step + 1} max={6} aria-label="Onboarding step"/>
    <p>Step {step + 1} of 6. All profile fields except your first name are optional.</p>
    <form className="journey-stack" onSubmit={event => void store(event, step === 5)}>
      {steps[step][1].map(([key, label]) => {
        const numeric = ["rank", "marksPercent", "budgetPaise"].includes(key);
        const scale = key === "budgetPaise" ? 100 : 1;
        return <label key={key}>{label}<input required={key === "firstName"} maxLength={100}
          type={numeric ? "number" : "text"} min={key === "rank" ? 1 : 0} max={key === "marksPercent" ? 100 : key === "budgetPaise" ? 10000000 : undefined}
          step={key === "marksPercent" || key === "budgetPaise" ? "0.01" : undefined}
          value={numeric ? values[key] == null ? "" : Number(values[key]) / scale : String(values[key] ?? "")}
          onChange={event => update(key, numeric ? event.target.value ? key === "marksPercent" ? Number(event.target.value) : Math.round(Number(event.target.value) * scale) : null : event.target.value)}/></label>;
      })}
      {step === 4 && <>
        <label className="journey-check"><input type="checkbox" checked={Boolean(values.guidance)} onChange={event => update("guidance", event.target.checked)}/> I’m interested in counselling</label>
        <label>Preferred communication<select value={String(values.channel ?? "")} onChange={event => update("channel", event.target.value)}>
          <option value="">No preference</option><option value="EMAIL">Email</option><option value="PHONE">Phone</option>
        </select></label>
        <p>Use the Guidance page if you want to submit a callback request.</p>
      </>}
      {step === 5 && <>
        <dl className="journey-review">{steps.flatMap(([, fields]) => fields).filter(([key]) => values[key] != null && values[key] !== "")
          .map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{key === "budgetPaise" ? Number(values[key]) / 100 : String(values[key])}</dd></div>)}</dl>
        <label className="journey-check"><input required type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)}/> Save these details to my student profile for admission planning.</label>
      </>}
      <div className="journey-actions">
        {step > 0 && <button type="button" disabled={busy} onClick={() => setStep(step - 1)}>Back</button>}
        <button className="button" disabled={busy}>{busy ? "Saving…" : step === 5 ? "Save profile" : "Save and continue"}</button>
      </div>
      <p role="status">{status}</p>
    </form>
  </section>;
}
