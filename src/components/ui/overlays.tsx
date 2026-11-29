import type { ReactElement, ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import { X } from 'lucide-react'
import { Toaster } from 'sonner'
import { cn } from '@/utils/cn'
import { Button } from './primitives'

interface OverlayProps {
  trigger: ReactElement
  title: string
  description: string
  children: ReactNode
}

function Overlay({ trigger, title, description, children, drawer }: OverlayProps & { drawer?: boolean }) {
  return <Dialog.Root>
    <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50" />
      <Dialog.Content className={cn('fixed z-50 overflow-y-auto bg-white p-6 shadow-xl', drawer
        ? 'inset-y-0 right-0 w-full max-w-sm'
        : 'left-1/2 top-1/2 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl')}>
        <Dialog.Title className="pr-9 font-heading text-xl font-semibold">{title}</Dialog.Title>
        <Dialog.Description className="mt-2 text-sm text-muted-foreground">{description}</Dialog.Description>
        <Dialog.Close asChild>
          <Button variant="ghost" aria-label="Close" className="absolute right-3 top-3 min-h-9 px-2"><X size={18} /></Button>
        </Dialog.Close>
        <div className="mt-5">{children}</div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

export function Modal(props: OverlayProps) {
  return <Overlay {...props} />
}

export function Drawer(props: OverlayProps) {
  return <Overlay {...props} drawer />
}

export const DrawerClose = Dialog.Close

export function ConfirmationDialog({ onConfirm, confirmLabel = 'Confirm', ...props }: Omit<OverlayProps, 'children'> & {
  onConfirm: () => void
  confirmLabel?: string
}) {
  return <Modal {...props}>
    <div className="flex justify-end gap-3">
      <Dialog.Close asChild><Button variant="outline">Cancel</Button></Dialog.Close>
      <Dialog.Close asChild><Button variant="destructive" onClick={onConfirm}>{confirmLabel}</Button></Dialog.Close>
    </div>
  </Modal>
}

export const TooltipProvider = TooltipPrimitive.Provider

export function Tooltip({ children, label }: { children: ReactElement; label: string }) {
  return <TooltipPrimitive.Root>
    <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content sideOffset={6} className="z-50 rounded-md bg-foreground px-3 py-2 text-xs text-white">{label}</TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  </TooltipPrimitive.Root>
}

export function ToastNotifications() {
  return <Toaster position="bottom-right" richColors closeButton />
}

export { toast } from 'sonner'
