import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cn } from '@/utils/cn'

const variants = {
  primary: 'bg-primary text-white hover:bg-blue-700',
  outline: 'border border-input bg-white text-foreground hover:bg-muted',
  ghost: 'text-foreground hover:bg-muted',
  destructive: 'bg-destructive text-white hover:bg-red-800',
}

export function Button({ asChild, variant = 'primary', className, type, ...props }: ComponentProps<'button'> & {
  asChild?: boolean
  variant?: keyof typeof variants
}) {
  const Component = asChild ? Slot : 'button'
  return <Component {...(!asChild && { type: type ?? 'button' })} className={cn('inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50', variants[variant], className)} {...props} />
}

export const fieldClass = 'flex min-h-11 w-full rounded-lg border border-input bg-white px-3 py-2 text-sm placeholder:text-muted-foreground disabled:opacity-50'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(fieldClass, className)} {...props} />
}

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('rounded-2xl border border-border bg-card p-5 shadow-xs', className)} {...props} />
}

export function Badge({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground', className)} {...props} />
}

export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return <div aria-hidden="true" className={cn('rounded-md bg-slate-200 motion-safe:animate-pulse', className)} {...props} />
}
