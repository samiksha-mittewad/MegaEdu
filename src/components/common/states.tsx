import type { ReactNode } from 'react'
import { CircleAlert, Inbox } from 'lucide-react'
import { Button, Card } from '@/components/ui/primitives'

export function SectionHeading({ eyebrow, title, description }: { eyebrow?: string; title: string; description?: string }) {
  return <header>
    {eyebrow && <p className="mb-3 text-xs font-bold uppercase tracking-[.16em] text-blue-700">{eyebrow}</p>}
    <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
    {description && <p className="mt-3 max-w-xl leading-relaxed text-muted-foreground">{description}</p>}
  </header>
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <Card className="grid justify-items-center gap-3 px-6 py-10 text-center">
    <Inbox className="text-primary" aria-hidden="true" />
    <h2 className="text-lg font-semibold">{title}</h2>
    <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{description}</p>
    {action}
  </Card>
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <Card>
    <div role="alert" className="flex items-center gap-2 text-sm text-destructive"><CircleAlert size={18} aria-hidden="true" />{message}</div>
    {onRetry && <Button variant="outline" className="mt-4" onClick={onRetry}>Try again</Button>}
  </Card>
}
