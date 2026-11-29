import { ArrowUpRight, MapPin } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { publicPages, site } from '@/config/site'
import { Button } from '@/components/ui/primitives'
import { Brand } from './Brand'
import { MobileNav } from './MobileNav'

const mainLinks = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
  { to: '/services', label: 'Services' },
  { to: '/colleges', label: 'Colleges' },
  { to: '/neet-college-predictor', label: 'NEET Predictor' },
]

export function PublicLayout() {
  return <div className="flex min-h-dvh flex-col bg-white">
    <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
    <div className="bg-foreground text-slate-200">
      <div className="site-container flex min-h-9 items-center justify-between gap-4 text-xs">
        <span className="flex items-center gap-1.5"><MapPin size={13} aria-hidden="true" className="text-amber-400" />{site.location}</span>
        <Link to="/admin/login" className="flex items-center gap-1 font-medium hover:text-white">Admin portal <ArrowUpRight size={12} aria-hidden="true" /></Link>
      </div>
    </div>
    <header className="border-b border-border bg-white">
      <div className="site-container flex min-h-[72px] items-center justify-between gap-5">
        <Brand />
        <nav aria-label="Main navigation" className="hidden items-center gap-6 lg:flex xl:gap-8">
          {mainLinks.map(item => <NavLink key={item.to} end={item.to === '/'} to={item.to} className="py-6 text-sm font-medium text-muted-foreground hover:text-primary aria-[current=page]:text-primary">{item.label}</NavLink>)}
        </nav>
        <div className="hidden lg:block"><Button asChild><Link to="/appointments">Counselling <ArrowUpRight size={16} aria-hidden="true" /></Link></Button></div>
        <div className="lg:hidden"><MobileNav label="Open site navigation" items={[{ to: '/', label: 'Home' }, ...publicPages.filter(page => page.path !== '/neet-college-predictor/results').map(page => ({ to: page.path, label: page.title }))]} /></div>
      </div>
    </header>
    <main id="main-content" tabIndex={-1} className="flex-1"><Outlet /></main>
    <footer className="bg-foreground py-12 text-white">
      <div className="site-container grid gap-10 md:grid-cols-[1fr_2fr]">
        <div><Brand inverse /><p className="mt-4 text-sm text-slate-300">{site.location}, India</p></div>
        <nav aria-label="Footer navigation" className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3">
          {publicPages.filter(page => page.path !== '/neet-college-predictor/results').map(page => <Link key={page.path} to={page.path} className="text-sm text-slate-300 hover:text-white hover:underline">{page.title}</Link>)}
        </nav>
      </div>
    </footer>
  </div>
}
