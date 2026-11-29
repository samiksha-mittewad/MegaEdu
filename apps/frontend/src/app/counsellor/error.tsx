"use client";

import Link from "next/link";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return <main className="site-width py-8">
    <h1 className="text-2xl font-bold">The workspace couldn’t load</h1>
    <p className="my-4 text-megas-muted">Try again. If the problem continues, return to the homepage.</p>
    <div className="action-row"><button type="button" className="button" onClick={reset}>Try again</button><Link href="/" className="button button-outline">Go to homepage</Link></div>
  </main>;
}
