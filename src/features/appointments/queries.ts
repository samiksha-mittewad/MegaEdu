import { queryOptions } from '@tanstack/react-query'
import { dataService } from '@/services'

export const appointmentsQuery = queryOptions({
  queryKey: ['appointments'],
  queryFn: ({ signal }) => dataService.listAppointments(signal),
})
