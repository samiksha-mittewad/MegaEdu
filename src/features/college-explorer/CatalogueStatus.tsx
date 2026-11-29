import { useQuery } from '@tanstack/react-query'
import { EmptyState, ErrorState } from '@/components/common/states'
import { Skeleton } from '@/components/ui/primitives'
import { env } from '@/config/env'
import { collegesQuery } from './queries'

export function CatalogueStatus() {
  const query = useQuery(collegesQuery)

  if (query.isPending) {
    return <div role="status"><span className="sr-only">Checking catalogue availability</span><Skeleton className="h-28" /></div>
  }

  if (query.isError) {
    return <ErrorState message="The catalogue data source could not be reached." onRetry={() => void query.refetch()} />
  }

  const source = env.useMockApi ? 'The development adapter is active.' : 'The configured API responded.'
  return <EmptyState title="College explorer preview" description={source + ' College browsing is scheduled for a later phase.'} />
}
