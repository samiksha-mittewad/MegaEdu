"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, BookOpen, ClipboardList, Compass, GitCompareArrows, GraduationCap, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { Reveal } from "@/app/ui/motion";
import { Skeleton } from "@/app/ui/states";
import { authorities, authorityQuotas, categories, courses, examYears, fee, href, number, ownerships, predictionSchema, rounds, stateCategories, states, type PredictionInput } from "./model";
import { predictPublished } from "./prediction-api";
import { Notice } from "./shared";
import { usePredictions } from "./state";

const steps = ["Exam details", "Eligibility", "Preferences", "Review"];
const keys: FieldPath<PredictionInput>[][] = [
  ["year", "air", "marks", "categoryRank"],
  ["domicile", "category", "stateCategory", "pwd", "minority", "nri"],
  ["authority", "quota", "round", "course", "states", "ownership", "budget", "location"],
];

function SearchChoices({ title, values, selected, onChange }: { title: string; values: readonly string[]; selected: readonly string[]; onChange: (items: string[]) => void }) {
  const [query, setQuery] = useState("");
  const matched = values.filter(value => value.toLowerCase().includes(query.trim().toLowerCase()));
  return <details className="neet-disclosure">
    <summary>{title} · {selected.length ? `${selected.length} selected` : "Any"}</summary>
    <label className="field-label">Search {title.toLowerCase()}<input type="search" className="field" value={query} onChange={event => setQuery(event.target.value)}/></label>
    {selected.length > 0 && <p className="field-hint my-2">{selected.join(", ")}</p>}
    <div className="neet-checkbox-list">
      {matched.map(value => <label key={value}><input type="checkbox" checked={selected.includes(value)} onChange={() => onChange(selected.includes(value) ? selected.filter(item => item !== value) : [...selected, value])}/>{value}</label>)}
      {!matched.length && <p className="field-hint">No matching options.</p>}
    </div>
  </details>;
}

export function PredictorLanding({ student }: { student?: boolean }) {
  return <>
    <section className="neet-hero">
      <div>
        <p className="eyebrow">NEET UG · College planning</p>
        <h1>Find the right path to medical college.</h1>
        <p>Start with your All India Rank. Explore how college options, counselling seats and annual tuition can shape your shortlist.</p>
        <div className="action-row"><a className="button" href="#prediction-form">Start prediction <ArrowRight size={17} aria-hidden="true"/></a><Link className="button button-outline" href={href("cutoffs", student)}>Explore historical cutoffs</Link></div>
      </div>
      <Reveal preset="image" className="neet-hero-visual">
        <span className="neet-visual-icon"><GraduationCap size={26} aria-hidden="true"/></span>
        <p>Admissions planner</p><h2>Rank to shortlist</h2>
        <ol>{[["Your starting point", "NEET rank and exam year"], ["Your preferences", "Authority, course and budget"], ["Your plan", "Compare, save and order choices"]].map(([title, text], index) => <li key={title}><span>0{index + 1}</span><div><strong>{title}</strong><small>{text}</small></div></li>)}</ol>
      </Reveal>
    </section>
    <Notice/>
    <PredictionForm student={student}/>
    <Reveal><section className="neet-section">
      <h2>How it works</h2><div className="neet-steps-info">{[
        [ClipboardList, "Enter examination details", "Use AIR from your scorecard."],
        [Compass, "Set preferences", "Choose an authority, course and budget."],
        [Search, "Explore the examples", "Review illustrated seat options and cutoff ranges."],
        [GitCompareArrows, "Plan your shortlist", "Compare colleges and order your choices."],
      ].map(([Icon, title, copy]) => {
        const StepIcon = Icon as typeof Compass;
        return <article key={title as string}><StepIcon aria-hidden="true" size={21}/><h3>{title as string}</h3><p>{copy as string}</p></article>;
      })}</div>
    </section></Reveal>
    <section className="neet-section neet-split">
      <div><p className="eyebrow">Authorities and courses</p><h2>Understand who runs counselling.</h2><p>MCC coordinates designated national counselling seats. Maharashtra’s State CET Cell runs state counselling. Coverage includes MBBS and BDS where records are available. Check official notices for applicable rules.</p></div>
      <div className="neet-panel"><BookOpen size={21} aria-hidden="true"/><h3>Check official notices</h3><p>Use official sources for current rules, registration, seat matrices and allotment records.</p><div className="action-row"><a className="text-action" href="https://mcc.nic.in/">MCC</a><a className="text-action" href="https://cetcell.mahacet.org/">Maharashtra CET Cell</a><Link className="text-action" href={href("colleges", student)}>Browse colleges</Link></div></div>
    </section>
    <section className="neet-section neet-split"><div><p className="eyebrow">Questions</p><h2>Before you start.</h2><Link className="text-action" href="/#contact">Talk to a counsellor <ArrowRight size={16} aria-hidden="true"/></Link></div>
      <div className="questions"><details><summary>Does this predict my admission?</summary><p>No. Completed rounds compare your rank with published cutoff records. The comparison is not an admission probability.</p></details><details><summary>Do I need an account?</summary><p>The predictor is open to everyone. Your form and result history remain in this tab until refresh.</p></details><details><summary>Are fees the total cost?</summary><p>Annual tuition refers to annual tuition only. Check official fee orders for other charges.</p></details></div>
    </section>
  </>;
}

function PredictionForm({ student }: { student?: boolean }) {
  const router = useRouter();
  const sessions = usePredictions();
  const [step, setStep] = useState(0);
  const [failure, setFailure] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const controller = useRef<AbortController>(null);
  const { register, handleSubmit, control, setValue, getValues, trigger, formState: { errors, isSubmitting } } = useForm<PredictionInput>({
    defaultValues: sessions.draft, resolver: zodResolver(predictionSchema), mode: "onTouched",
  });
  const values = useWatch({ control }) as PredictionInput;
  const authority = values.authority ?? "MCC";
  const stateApplicable = authority === "Maharashtra CET Cell" || values.domicile === "Maharashtra";
  function jump(target: number) { sessions.setDraft(getValues()); moved.current = true; setStep(target); }
  useEffect(() => { if (moved.current) heading.current?.focus(); }, [step]);
  useEffect(() => () => controller.current?.abort(), []);
  function select(name: FieldPath<PredictionInput>, label: string, options: readonly string[], placeholder?: string) {
    return <label className="field-label">{label}<select className="field" {...register(name)}>{placeholder && <option value="">{placeholder}</option>}{options.map(item => <option key={item}>{item}</option>)}</select>{errors[name as keyof PredictionInput]?.message && <span className="field-error">{String(errors[name as keyof PredictionInput]?.message)}</span>}</label>;
  }
  function authorityField() {
    return <label className="field-label">Counselling authority<select className="field" {...register("authority", { onChange: () => setValue("quota", "") })}>{authorities.map(item => <option key={item}>{item}</option>)}</select></label>;
  }
  function numeric(name: "air" | "marks" | "categoryRank" | "budget", label: string, hint?: string) {
    const error = errors[name]?.message;
    return <label className="field-label">{label}<input className="field" inputMode="numeric" required={name === "air"} aria-invalid={Boolean(error)} aria-describedby={error || hint ? `neet-${name}-help` : undefined} {...register(name)}/>
      {(error || hint) && <span id={`neet-${name}-help`} className={error ? "field-error" : "field-hint"}>{error || hint}</span>}
    </label>;
  }
  async function submit(input: PredictionInput) {
    setFailure("");
    const request = new AbortController();
    controller.current = request;
    try {
      const session = await predictPublished(input, request.signal);
      if (request.signal.aborted) return;
      sessions.setDraft(input);
      sessions.add(session);
      router.push(href("results", student));
    } catch { if (!request.signal.aborted) setFailure("The comparison could not load. Please retry."); }
  }
  return <section id="prediction-form" className="neet-section neet-form-shell">
    <div className="neet-form-sidebar"><p className="eyebrow">Build a prediction</p><h2>Tell us what matters.</h2><ol className="neet-step-list">{steps.map((label, index) => <li key={label} aria-current={step === index ? "step" : undefined}><span>{index + 1}</span>{label}</li>)}</ol></div>
    <form className="neet-panel neet-form" noValidate onSubmit={event => {
      if (step === 3) { void handleSubmit(submit, invalid => {
        const index = keys.findIndex(fields => fields.some(field => invalid[field as keyof PredictionInput]));
        if (index >= 0) jump(index);
      })(event); } else { event.preventDefault(); void trigger(keys[step], { shouldFocus: true }).then(valid => { if (valid) jump(step + 1); }); }
    }}>
      <header><p className="field-hint">Step {step + 1} of {steps.length}</p><progress aria-label="Prediction form progress" max={4} value={step + 1}/><h2 tabIndex={-1} ref={heading}>{steps[step]}</h2></header>
      <div className="neet-step-content" key={step}>
      {step === 0 && <>
        <p className="field-hint">Enter your rank as it appears on your scorecard. Marks are optional and are never converted into rank.</p>
        <div className="form-grid">{select("year", "Exam year", examYears)}{numeric("air", "All India Rank (required)", "AIR ranks you among all candidates.")}{numeric("marks", "Marks (optional)", "Enter your reported marks. A verified year-specific scoring limit is unavailable.")}{numeric("categoryRank", "Category rank (optional)", "Your rank within the relevant category, separate from AIR.")}</div>
        <details className="neet-disclosure"><summary>AIR vs category rank</summary><p>AIR is your overall rank. Category rank applies within a specific category. AIR is compared only against published AIR records. State merit rankings are separate.</p></details>
      </>}
      {step === 1 && <>
        <p className="field-hint">The selected authority’s category filters matching seat labels. Domicile and other indicators do not determine eligibility here.</p>
        <div className="form-grid">
          {authorityField()}
          {select("domicile", "Domicile (optional)", states, "Not specified")}
          {select("category", "Central reservation category", categories)}
          {stateApplicable && select("stateCategory", "Maharashtra reservation category", stateCategories)}
        </div>
        <fieldset className="neet-checks"><legend>Optional eligibility indicators</legend>
          <label><input type="checkbox" {...register("pwd")}/> Persons with Disability (PwD)</label>
          <label><input type="checkbox" {...register("minority")}/> Interested in minority seats, if applicable</label>
          <label><input type="checkbox" {...register("nri")}/> Interested in NRI seats, if applicable</label>
        </fieldset>
      </>}
      {step === 2 && <>
        <div className="form-grid">
          {authorityField()}
          {select("quota", "Quota", authorityQuotas[authority], "Any quota")}
          {select("round", "Counselling round", rounds, "Any round")}{select("course", "Course", courses)}
          {numeric("budget", "Maximum annual tuition (INR)", "Tuition only. Hostel and other charges are excluded.")}
          <label className="field-label">City or state preference<input className="field" maxLength={100} placeholder="e.g. Pune" {...register("location")}/></label>
        </div>
        {values.budget && /^\d+$/.test(values.budget) && <p className="field-hint">Annual tuition target: {fee(Number(values.budget) * 100)}</p>}
        <SearchChoices title="Preferred states" values={states} selected={values.states ?? []} onChange={items => setValue("states", items as PredictionInput["states"], { shouldValidate: true })}/>
        <SearchChoices title="College ownership" values={ownerships} selected={values.ownership ?? []} onChange={items => setValue("ownership", items as PredictionInput["ownership"], { shouldValidate: true })}/>
        {authority === "Maharashtra CET Cell" && <p className="field-hint">To add a Maharashtra category filter, <button type="button" className="text-action" onClick={() => jump(1)}>review eligibility</button>.</p>}
      </>}
      {step === 3 && <>
        <div className="neet-review">
          <article><header><h3>Exam details</h3><button type="button" className="text-action" onClick={() => jump(0)}>Edit exam</button></header><p>NEET {values.year} · AIR {number(Number(values.air))}{values.marks ? ` · Marks ${values.marks}` : ""}{values.categoryRank ? ` · Category rank ${values.categoryRank}` : ""}</p></article>
          <article><header><h3>Eligibility</h3><button type="button" className="text-action" onClick={() => jump(1)}>Edit eligibility</button></header><p>{values.domicile || "Domicile not specified"} · Central: {values.category}{stateApplicable ? ` · State: ${values.stateCategory}` : ""}</p><p>{[values.pwd && "PwD", values.minority && "Minority", values.nri && "NRI"].filter(Boolean).join(" · ") || "No optional indicators selected"}</p></article>
          <article><header><h3>College preferences</h3><button type="button" className="text-action" onClick={() => jump(2)}>Edit preferences</button></header><p>{values.authority} · {values.course} · {values.quota || "Any quota"} · {values.round || "Any round"}</p><p>{[values.states?.join(", "), values.location, values.ownership?.join(", "), values.budget ? fee(Number(values.budget) * 100) + " per year" : "Any budget"].filter(Boolean).join(" · ")}</p></article>
        </div>
        <Notice/>
      </>}
      </div>
      {isSubmitting && <Skeleton label="Preparing results" rows={2}/>}
      {failure && <p className="feedback" data-tone="error" role="alert">{failure}</p>}
      <div className="action-row">
        {step > 0 && <button type="button" className="button button-outline" disabled={isSubmitting} onClick={() => jump(step - 1)}>Back</button>}
        <button className="button" disabled={isSubmitting}>{isSubmitting ? "Preparing results…" : step === 3 ? "Predict my colleges" : "Continue"} <ArrowRight size={16} aria-hidden="true"/></button>
        {isSubmitting && <button type="button" className="button button-outline" onClick={() => controller.current?.abort()}>Cancel</button>}
      </div>
    </form>
  </section>;
}
