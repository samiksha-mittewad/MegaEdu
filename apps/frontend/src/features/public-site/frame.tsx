import Link from "next/link";
import type { ReactNode } from "react";
import { Brand, PublicNavigation } from "@/app/ui/navigation";
import "./public-site.css";

export function PublicFrame({ title, summary, parent, children }: {
  title: string; summary?: string; parent?: { href: string; label: string }; children: ReactNode;
}) {
  return <>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <PublicNavigation/>
    <main id="main-content" tabIndex={-1}>
      <header className="publication-header">
        <div className="site-width publication-stack">
          <nav aria-label="Breadcrumb"><ol className="publication-crumbs"><li><Link href="/">Home</Link></li>
            {parent && <li><Link href={parent.href}>{parent.label}</Link></li>}<li aria-current="page">{title}</li></ol></nav>
          <h1>{title}</h1>{summary && <p>{summary}</p>}
        </div>
      </header>
      <div className="site-width section publication-stack">{children}</div>
    </main>
    <footer className="site-footer"><div className="site-width footer-grid"><Brand inverse/><nav className="publication-actions" aria-label="Footer">
      <Link href="/about">About</Link><Link href="/services">Services</Link><Link href="/admission-guides">Guides</Link><Link href="/contact">Contact</Link>
    </nav><Link className="button button-outline" href="/appointments">Request counselling</Link></div></footer>
  </>;
}
