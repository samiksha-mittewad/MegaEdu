import { Menu } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { Drawer, DrawerClose } from '@/components/ui/overlays'
import { Button } from '@/components/ui/primitives'

export function MobileNav({ label, items }: { label: string; items: ReadonlyArray<{ to: string; label: string }> }) {
  return <Drawer title={label} description="Choose a page to visit." trigger={<Button variant="outline" className="px-3" aria-label={label}><Menu size={21} /></Button>}>
    <nav aria-label={label} className="grid gap-1">
      {items.map(item => <DrawerClose key={item.to} asChild>
        <NavLink to={item.to} end className="rounded-lg px-3 py-3 text-sm font-medium hover:bg-muted aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground">{item.label}</NavLink>
      </DrawerClose>)}
    </nav>
  </Drawer>
}
