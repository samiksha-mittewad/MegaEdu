import { apiClient } from './client'
import type { DataService } from './contracts'

async function get<T>(path: string, signal?: AbortSignal) {
  const response = await apiClient.get<T>(path, { signal })
  return response.data
}

export const httpAdapter: DataService = {
  listColleges: signal => get('/colleges', signal),
  listCourses: signal => get('/courses', signal),
  listEnquiries: signal => get('/enquiries', signal),
  listAppointments: signal => get('/appointments', signal),
  listAdmissions: signal => get('/admissions', signal),
  listUsers: signal => get('/users', signal),
  listCutoffs: signal => get('/cutoffs', signal),
  predict: async (request, signal) => (await apiClient.post('/predictions', request, { signal })).data,
}
