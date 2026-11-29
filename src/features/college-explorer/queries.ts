import { queryOptions } from '@tanstack/react-query'
import { dataService } from '@/services'

export const collegesQuery = queryOptions({
  queryKey: ['colleges'],
  queryFn: ({ signal }) => dataService.listColleges(signal),
})
