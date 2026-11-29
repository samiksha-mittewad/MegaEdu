"use client";
import { useState } from "react";
import { LogOut } from "lucide-react";

export function Logout({ staff }: { staff: boolean }) {
  const [error, setError] = useState(false);
  return <><button type="button" className="portal-brand" onClick={async () => {
    try {
      const response = await fetch(`/api/auth/${staff ? "staff" : "student"}/sign-out`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (!response.ok) throw new Error();
      window.location.assign(staff ? "/admin/login" : "/login");
    } catch { setError(true); }
  }}><LogOut size={17}/> Sign out</button>{error && <p role="alert">Couldn’t sign out. Please try again.</p>}</>;
}
