import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Breadcrumb } from '@/components/ui/data'
import { Badge, Button } from '@/components/ui/primitives'
import { EmptyState } from '@/components/common/states'
import { CatalogueStatus } from '@/features/college-explorer/CatalogueStatus'
import { predictorPath, predictorResultsPath } from '@/features/neet-predictor/paths'

export function PlaceholderPage({ title, path }: { title: string; path: string }) {
  const isPredictor = path === predictorPath
  const isResults = path === predictorResultsPath
  const action = isPredictor || isResults
    ? <Button asChild variant="outline"><Link to={isPredictor ? predictorResultsPath : predictorPath}>{isPredictor ? 'View results placeholder' : 'Back to predictor'} <ArrowRight size={16} aria-hidden="true" /></Link></Button>
    : undefined
  return <div className="site-container max-w-5xl py-12 sm:py-16">
    <Breadcrumb items={[{ label: 'Home', to: '/' }, { label: title }]} />
    <Badge className="mt-7">Development preview</Badge>
    <h1 tabIndex={-1} className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
    <div className="mt-8">{path === '/colleges' ? <CatalogueStatus /> : <EmptyState title="Coming in a later phase" description="This page reserves a place for the feature in the admissions portal." action={action} />}</div>
  </div>
}
