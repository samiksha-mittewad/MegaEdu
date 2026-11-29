import type { ComponentProps } from 'react'
import * as SelectPrimitive from '@radix-ui/react-select'
import * as CheckboxPrimitive from '@radix-ui/react-checkbox'
import * as RadioPrimitive from '@radix-ui/react-radio-group'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/utils/cn'
import { fieldClass } from './primitives'

export interface Choice {
  value: string
  label: string
  disabled?: boolean
}

export function Select({ id, label, options, placeholder = 'Select an option', ...props }: ComponentProps<typeof SelectPrimitive.Root> & {
  id: string
  label: string
  options: Choice[]
  placeholder?: string
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <SelectPrimitive.Root {...props}>
        <SelectPrimitive.Trigger id={id} className={cn(fieldClass, 'items-center justify-between gap-2')}>
          <SelectPrimitive.Value placeholder={placeholder} />
          <SelectPrimitive.Icon><ChevronDown size={16} /></SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content position="popper" sideOffset={4} className="z-50 max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] overflow-auto rounded-lg border border-border bg-card p-1 shadow-lg">
            <SelectPrimitive.Viewport>
              {options.map(option => <SelectPrimitive.Item key={option.value} value={option.value} disabled={option.disabled} className="flex cursor-default items-center justify-between gap-2 rounded px-3 py-2 text-sm outline-none data-disabled:opacity-50 data-highlighted:bg-secondary">
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator><Check size={14} /></SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>)}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </div>
  )
}

export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return <CheckboxPrimitive.Root className={cn('grid size-5 shrink-0 place-items-center rounded border border-input bg-white data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-white disabled:opacity-50', className)} {...props}>
    <CheckboxPrimitive.Indicator><Check size={14} /></CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
}

export function RadioGroup({ label, options, className, ...props }: ComponentProps<typeof RadioPrimitive.Root> & { label: string; options: Choice[] }) {
  return <RadioPrimitive.Root aria-label={label} className={cn('grid gap-3', className)} {...props}>
    {options.map(option => <label key={option.value} className="flex items-center gap-2 text-sm">
      <RadioPrimitive.Item value={option.value} disabled={option.disabled} className="grid size-5 place-items-center rounded-full border border-input data-[state=checked]:border-primary disabled:opacity-50">
        <RadioPrimitive.Indicator className="size-2.5 rounded-full bg-primary" />
      </RadioPrimitive.Item>
      {option.label}
    </label>)}
  </RadioPrimitive.Root>
}

export const Tabs = TabsPrimitive.Root
export const TabsContent = TabsPrimitive.Content

export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cn('inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1', className)} {...props} />
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return <TabsPrimitive.Trigger className={cn('rounded-md px-3 py-2 text-sm font-medium text-muted-foreground data-[state=active]:bg-white data-[state=active]:text-foreground data-[state=active]:shadow-xs disabled:opacity-50', className)} {...props} />
}
