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

const links = [{ href: "#pathways", label: "Pathways" }, { href: "#services", label: "Services" }, { href: "#colleges", label: "Colleges" }, { href: "#results", label: "Results" }, { href: "/neet-college-predictor", label: "NEET predictor" }];

export function PublicNavigation() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("");
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 16);
    const hash = () => setActive(window.location.hash);
    update();
    hash();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("hashchange", hash);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("hashchange", hash);
    };
  }, []);
  const items = links.map(link => link.href.startsWith("#") ?
    <Link key={link.href} href={"/" + link.href} aria-current={pathname === "/" && active === link.href ? "location" : undefined}>{link.label}</Link> :
    <Link key={link.href} href={link.href} aria-current={pathname.startsWith(link.href) ? "page" : undefined}>{link.label}</Link>);
  return <header className="site-header" data-scrolled={scrolled}>
    <div className="site-width site-nav">
      <Brand/>
      <nav className="desktop-links" aria-label="Main navigation">{items}</nav>
      <div className="desktop-actions"><Link className="text-action" href="/login">Student login</Link><Link href="/#contact" className="button">Request counselling <ArrowRight size={16} aria-hidden="true"/></Link></div>
      <MobileNavigation title="Site menu"><nav className="drawer-links" aria-label="Site navigation">{items}<Link href="/login">Student login</Link><Link href="/#contact">Request counselling</Link></nav></MobileNavigation>
    </div>
  </header>;
}
