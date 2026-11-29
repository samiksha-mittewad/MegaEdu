import { ArrowRight, ArrowUpRight, CalendarDays, Compass, GraduationCap, MapPin, Sparkles } from 'lucide-react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import heroImage from '@/assets/campus-students.webp'
import { SectionHeading } from '@/components/common/states'
import { Button, Card } from '@/components/ui/primitives'
import { site } from '@/config/site'
import { predictorPath } from '@/features/neet-predictor/paths'

const resources = [
  { title: 'Medical College Explorer', description: 'Browse medical colleges and discover the courses they offer.', to: '/colleges', icon: GraduationCap, style: 'bg-blue-50 text-blue-700', link: 'Explore colleges' },
  { title: 'NEET UG College Predictor', description: 'Preview the planned tool for exploring options based on your NEET rank.', to: predictorPath, icon: Sparkles, style: 'bg-amber-50 text-amber-800', link: 'View predictor' },
  { title: 'Counselling Appointments', description: 'Visit the space reserved for booking an admissions counselling session.', to: '/appointments', icon: CalendarDays, style: 'bg-emerald-50 text-emerald-800', link: 'View appointments' },
]

export function HomePage() {
  return <>
    <section className="hero-grid border-b border-border">
      <div className="site-container grid items-center gap-9 py-12 sm:py-16 lg:grid-cols-[1fr_1fr] lg:gap-14 lg:py-[4.5rem]">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28 }}>
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800"><Compass size={15} aria-hidden="true" /> Education and admission guidance</p>
          <h1 tabIndex={-1} className="max-w-[12ch] text-[clamp(2.6rem,5.05vw,4.35rem)] font-semibold leading-[1.09] tracking-[-.055em]">A clearer path to <span className="text-primary">your future.</span></h1>
          <p className="mt-5 max-w-[31rem] text-base leading-7 text-muted-foreground sm:text-lg">Explore medical education options and prepare for your next admissions decision with MEGA’S Education Consultancy.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild className="min-h-12 px-5"><Link to="/colleges">Explore colleges <ArrowRight size={17} aria-hidden="true" /></Link></Button>
            <Button asChild variant="outline" className="min-h-12 px-5"><Link to="/services">View services</Link></Button>
          </div>
        </motion.div>
        <figure className="relative mx-0 overflow-hidden rounded-[1.4rem] bg-slate-200 shadow-lg shadow-slate-900/10">
          <img src={heroImage} width={1200} height={900} alt="Two students reviewing notes together on a college campus" fetchPriority="high" className="aspect-[4/3] w-full object-cover" />
          <figcaption className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2.5 text-xs font-semibold shadow-sm sm:bottom-5 sm:left-5"><MapPin size={16} aria-hidden="true" className="text-primary" />{site.location}</figcaption>
        </figure>
      </div>
    </section>
    <section className="site-container py-12 sm:py-15">
      <SectionHeading eyebrow="Development preview" title="Explore admissions resources" description="Preview where the college, predictor and counselling tools will live." />
      <div className="mt-7 grid gap-4 md:grid-cols-3">
        {resources.map(({ title, description, to, icon: Icon, style, link }) => <Card key={to} className="flex flex-col items-start p-6 transition-shadow hover:shadow-md">
          <div className={'mb-4 grid size-10 place-items-center rounded-lg ' + style}><Icon size={21} aria-hidden="true" /></div>
          <h3 className="text-base font-semibold">{title}</h3>
          <p className="mb-5 mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
          <Link to={to} className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">{link}<ArrowUpRight size={15} aria-hidden="true" /></Link>
        </Card>)}
      </div>
    </section>
  </>
}
