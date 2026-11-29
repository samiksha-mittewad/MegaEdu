import { queryOptions } from '@tanstack/react-query'
import { dataService } from '@/services'

export const enquiriesQuery = queryOptions({
  queryKey: ['enquiries'],
  queryFn: ({ signal }) => dataService.listEnquiries(signal),
})
