import { Link } from 'react-router-dom'
import { LayoutDashboard, LockKeyhole } from 'lucide-react'
import { Badge, Button, Card } from '@/components/ui/primitives'
import { Breadcrumb } from '@/components/ui/data'
import { EmptyState } from '@/components/common/states'

export function AdminPage({ title }: { title: string }) {
  return <>
    <Breadcrumb items={[{ label: 'Admin', to: '/admin/dashboard' }, { label: title }]} />
    <h1 tabIndex={-1} className="mb-6 mt-4 text-3xl font-semibold tracking-tight">{title}</h1>
    <EmptyState title="Development placeholder" description="This workspace module will be available in a later phase." />
  </>
}

export function AdminLoginPage() {
  return <Card className="w-full max-w-md p-7 sm:p-9">
    <div className="mb-5 grid size-12 place-items-center rounded-xl bg-secondary text-secondary-foreground"><LockKeyhole size={23} aria-hidden="true" /></div>
    <Badge>Development preview</Badge>
    <h1 tabIndex={-1} className="mt-4 text-2xl font-semibold tracking-tight">Admin sign-in</h1>
    <p className="mt-3 text-sm leading-6 text-muted-foreground">Sign-in is scheduled for a later phase. Use the dashboard preview to explore the admin workspace.</p>
    <Button asChild className="mt-6 w-full"><Link to="/admin/dashboard"><LayoutDashboard size={17} aria-hidden="true" /> Open dashboard preview</Link></Button>
  </Card>
}
