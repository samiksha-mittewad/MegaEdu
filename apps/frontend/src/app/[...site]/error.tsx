"use client";

import Link from "next/link";

export default function PublicPageError({ reset }: { reset: () => void }) {
  return <main className="site-width section">
    <h1>This page is temporarily unavailable</h1>
    <p>Please retry or return to the homepage.</p>
    <div className="action-row mt-4"><button className="button" onClick={reset}>Retry</button><Link href="/">Back to home</Link></div>
  </main>;
}
