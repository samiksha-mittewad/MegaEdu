"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return <Link className={inverse ? "brand brand-inverse" : "brand"} href="/" aria-label="MEGA’S Education home">
    <span className="brandmark" aria-hidden="true">M</span>
    <span>MEGA’S<small>EDUCATION</small></span>
  </Link>;
}

export function MobileNavigation({ title, children }: { title: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return <div className="mobile-nav">
    <button ref={trigger} type="button" className="icon-button" aria-label={title} aria-haspopup="dialog" aria-expanded={open} onClick={() => {
      dialog.current?.showModal();
      setOpen(true);
    }}><Menu aria-hidden="true" size={22}/></button>
    <dialog ref={dialog} className="mobile-drawer" aria-label={title} onClose={() => { setOpen(false); trigger.current?.focus(); }}>
      <div className="drawer-top"><strong>{title}</strong><button className="icon-button" type="button" aria-label="Close menu" onClick={() => dialog.current?.close()}><X size={21} aria-hidden="true"/></button></div>
      <div onClick={event => { if ((event.target as HTMLElement).closest("a")) dialog.current?.close(); }}>{children}</div>
    </dialog>
  </div>;
}

const links = [{ href: "/about", label: "About" }, { href: "/services", label: "Services" }, { href: "/courses", label: "Courses" }, { href: "/colleges", label: "Colleges" }, { href: "/neet-college-predictor", label: "NEET predictor" }];
const resources = [{ href: "/communities", label: "Student communities" }, { href: "/education-resources", label: "Educational resources" }, { href: "/counselling-packages", label: "Counselling packages" }, { href: "/admission-guides", label: "Admission guides" }, { href: "/blogs", label: "Articles" },
  { href: "/admission-updates", label: "Admission updates" }, { href: "/success-stories", label: "Success stories" }, { href: "/faq", label: "FAQs" }, { href: "/contact", label: "Contact" }];

export function PublicNavigation() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 16);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  const item = (link: { href: string; label: string }) => <Link key={link.href} href={link.href}
    aria-current={pathname === link.href || pathname.startsWith(link.href + "/") ? "page" : undefined}>{link.label}</Link>;
  const dropdown = useRef<HTMLDetailsElement>(null);
  return <header className="site-header" data-scrolled={scrolled}>
    <div className="site-width site-nav">
      <Brand/>
      <nav className="desktop-links" aria-label="Main navigation">{links.map(item)}
        <details className="site-resource-menu" ref={dropdown} onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }} onKeyDown={event => {
          if (event.key === "Escape") { event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus(); }
        }}><summary>More</summary><div onClick={() => { if (dropdown.current) dropdown.current.open = false; }}>{resources.map(item)}</div></details>
      </nav>
      <div className="desktop-actions"><Link className="text-action" href="/login">Student login</Link><Link href="/appointments" className="button">Request counselling <ArrowRight size={16} aria-hidden="true"/></Link></div>
      <MobileNavigation title="Site menu"><nav className="drawer-links" aria-label="Site navigation">{links.map(item)}{resources.map(item)}<Link href="/login">Student login</Link><Link href="/appointments">Request counselling</Link></nav></MobileNavigation>
    </div>
  </header>;
}
