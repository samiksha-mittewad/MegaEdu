"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

const schema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(100, "Use up to 100 characters."),
  email: z.string().trim().pipe(z.email({ error: "Enter a valid email address." })),
  phone: z.string().trim().regex(/^[+0-9 ()-]{8,20}$/, "Enter a phone number with 8–20 characters."),
  exam: z.string().refine(value => ["NEET", "JEE", "MHT_CET", "OTHER"].includes(value), "Choose an entrance exam or Other."),
  consent: z.boolean().refine(value => value, "Confirm that we may contact you about this request."),
  company: z.string().max(0),
  message: z.string().trim().max(1000, "Use up to 1,000 characters."),
});
type EnquiryValues = z.input<typeof schema>;

export function Enquiry({ entryPoint = "home", initialMessage }: { entryPoint?: "home" | "contact" | "appointments"; initialMessage?: string }) {
  const requestId = useRef<string | null>(null);
  const id = useId();
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<EnquiryValues>({ resolver: zodResolver(schema), mode: "onBlur", defaultValues: { exam: "", message: initialMessage ?? "", consent: false, company: "" } });
  function feedback(name: keyof EnquiryValues, hint?: string) {
    const errorMessage = errors[name]?.message;
    return {
      attrs: { "aria-invalid": Boolean(errorMessage), "aria-describedby": errorMessage || hint ? `${id}-${name}-help` : undefined },
      text: errorMessage || hint ? <span id={`${id}-${name}-help`} className={errorMessage ? "field-error" : "field-hint"}>{errorMessage || hint}</span> : null,
    };
  }
  async function submit({ consent, company, ...values }: EnquiryValues) {
    requestId.current ??= crypto.randomUUID();
    setError("");
    try {
      const response = await fetch("/api/v1/enquiries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...values, website: { requestId: requestId.current, entryPoint, consent, company } }) });
      if (response.status === 429) { setError("You’ve sent several requests recently. Please try again in 15 minutes."); return; }
      if (response.status === 422) { setError("Check your contact details and try again."); return; }
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (typeof result.data?.reference !== "string" || !result.data.reference) throw new Error();
      setReference(result.data.reference);
    } catch { setError("We couldn’t send your enquiry. Your details are still here. Please try again."); }
  }
  const name = feedback("name");
  const email = feedback("email");
  const phone = feedback("phone");
  const exam = feedback("exam");
  const consent = feedback("consent");
  const message = feedback("message", "You can share a question or the course you’re considering.");
  return reference ? <div className="form-panel" role="status"><h3>Enquiry received</h3><p>Your reference is <strong>{reference}</strong>. Keep it handy if you contact us about this request.</p></div>
    : <form id="counselling-form" aria-labelledby={`${id}-title`} className="form-panel" onSubmit={event => void handleSubmit(submit)(event)} noValidate>
      <header><h3 id={`${id}-title`}>Request a callback</h3><p>All fields are required except the message.</p></header>
      <div className="form-grid">
        <label className="field-label">Full name<input className="field" autoComplete="name" required maxLength={100} {...register("name")} {...name.attrs}/>{name.text}</label>
        <label className="field-label">Email<input className="field" type="email" autoComplete="email" required {...register("email")} {...email.attrs}/>{email.text}</label>
        <label className="field-label">Phone<input className="field" type="tel" autoComplete="tel" required maxLength={20} {...register("phone")} {...phone.attrs}/>{phone.text}</label>
        <label className="field-label">Entrance exam<select className="field" required {...register("exam")} {...exam.attrs}><option value="">Choose an exam</option><option>NEET</option><option>JEE</option><option value="MHT_CET">MHT-CET</option><option value="OTHER">Other / undecided</option></select>{exam.text}</label>
      </div>
      <label className="field-label">Message (optional)<textarea className="field" rows={3} maxLength={1000} {...register("message")} {...message.attrs}/>{message.text}</label>
      <div hidden aria-hidden="true"><label>Leave this field blank<input type="text" tabIndex={-1} autoComplete="off" {...register("company")}/></label></div>
      <label className="neet-check"><input type="checkbox" required {...register("consent")} {...consent.attrs}/> You may contact me about this counselling request.</label>{consent.text}
      <button className="button" disabled={isSubmitting}>{isSubmitting ? "Sending enquiry…" : "Request counselling"}<ArrowRight size={16} aria-hidden="true"/></button>
      {error && <div className="feedback" data-tone="error" role="alert">{error}</div>}
    </form>;
}
