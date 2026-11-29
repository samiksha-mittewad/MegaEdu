"use client";
import Link from "next/link";
import { RefreshCw, ShieldCheck } from "lucide-react";

export default function AdminError({ reset }: { reset: () => void }) {
  return <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
    <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <ShieldCheck className="mb-5 text-blue-600" size={32}/>
      <h1 className="text-2xl font-bold text-slate-900">Administration is temporarily unavailable</h1>
      <p className="mt-3 text-slate-600">We couldn’t load your workspace. Please retry when the connection is restored.</p>
      <button className="button mt-6" onClick={reset}><RefreshCw size={17}/> Retry</button>
      <Link className="ml-4 text-sm text-blue-700" href="/admin/login">Back to sign in</Link>
    </section>
  </main>;
}
