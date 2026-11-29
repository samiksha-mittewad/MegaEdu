"use client";

import Link from "next/link";
import { useState } from "react";

export function SaveCollege({ collegeId }: { collegeId: string }) {
  const [status, setStatus] = useState<"idle" | "working" | "saved" | "sign-in" | "error">("idle");
  async function save() {
    setStatus("working");
    try {
      const result = await fetch("/api/v1/student/portal/shortlist/" + encodeURIComponent(collegeId), {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}",
      });
      setStatus(result.ok ? "saved" : result.status === 401 || result.status === 403 ? "sign-in" : "error");
    } catch { setStatus("error"); }
  }
  if (status === "sign-in") return <Link className="text-action" href="/login">Sign in to save this college</Link>;
  return <div>
    <button className="text-action" type="button" onClick={() => void save()} disabled={status === "working" || status === "saved"}>
      {status === "saved" ? "Saved to your shortlist" : status === "working" ? "Saving…" : "Save college"}
    </button>
    {status === "error" && <p role="alert">Couldn’t save this college. Try again.</p>}
  </div>;
}
