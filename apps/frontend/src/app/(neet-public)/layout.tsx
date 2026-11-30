import Link from "next/link";
import type { ReactNode } from "react";
import { Brand, PublicNavigation } from "../ui/navigation";

export default function NeetLayout({ children }: { children: ReactNode }) {
  return <>
    <a className="skip-link" href="#neet-content">Skip to college guidance</a>
    <PublicNavigation/>
    <main id="neet-content" tabIndex={-1}>{children}</main>
    <footer className="site-footer"><div className="site-width footer-grid"><div><Brand inverse/><p>Admissions counselling in Akola, Maharashtra.</p></div><nav aria-label="College guidance footer"><strong>Explore</strong><Link href="/medical-colleges">Medical colleges</Link><Link href="/neet-cutoffs">Historical cutoffs</Link></nav><div><strong>Support</strong><Link href="/#contact">Request counselling</Link></div></div><div className="site-width footer-bottom">Historical records · Check official counselling notices.</div></footer>
  </>;
}
