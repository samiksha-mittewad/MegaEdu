import { GraduationCap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { site } from '@/config/site'

export function Brand({ inverse = false }: { inverse?: boolean }) {
  return <Link to="/" className="inline-flex w-fit items-center gap-2.5">
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-white"><GraduationCap size={23} aria-hidden="true" /></span>
    <span>
      <span className="block font-heading text-[1.05rem] font-bold leading-tight tracking-tight">{site.name}</span>
      <span className={inverse ? 'block text-xs text-slate-300' : 'block text-xs text-muted-foreground'}>{site.descriptor}</span>
    </span>
  </Link>
}
