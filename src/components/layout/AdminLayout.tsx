import { ArrowUpRight } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { adminPages } from '@/features/admin-dashboard/navigation'
import { Badge } from '@/components/ui/primitives'
import { Brand } from './Brand'
import { MobileNav } from './MobileNav'

export function AdminLayout() {
  const { pathname } = useLocation()
  const title = adminPages.find(page => pathname === '/admin/' + page.path)?.title ?? 'Admin'
  return <div className="min-h-dvh lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
    <a href="#admin-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
    <aside className="hidden border-r border-border bg-white px-4 py-6 lg:block">
      <div className="mb-8 pl-2"><Brand /></div>
      <nav aria-label="Admin navigation" className="grid gap-1">
        {adminPages.map(({ path, title, icon: Icon }) => <NavLink key={path} to={'/admin/' + path} end className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground"><Icon size={18} aria-hidden="true" />{title}</NavLink>)}
      </nav>
    </aside>
    <div>
      <header className="flex min-h-16 items-center justify-between gap-3 border-b border-border bg-white px-4 sm:px-8">
        <div className="flex items-center gap-3">
          <div className="lg:hidden"><MobileNav label="Open admin navigation" items={adminPages.map(page => ({ to: '/admin/' + page.path, label: page.title }))} /></div>
          <span className="text-sm font-semibold">{title}</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Badge className="hidden sm:inline-flex">Development</Badge>
          <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline">Public site <ArrowUpRight size={14} aria-hidden="true" /></Link>
        </div>
      </header>
      <main id="admin-content" tabIndex={-1} className="mx-auto max-w-6xl px-4 py-8 sm:px-8"><Outlet /></main>
    </div>
  </div>
}
