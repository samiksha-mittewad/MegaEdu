import type { DataService } from '@/services/contracts'

async function emptyList(signal?: AbortSignal): Promise<never[]> {
  signal?.throwIfAborted()
  return []
}

export const mockAdapter: DataService = {
  listColleges: emptyList,
  listCourses: emptyList,
  listEnquiries: emptyList,
  listAppointments: emptyList,
  listAdmissions: emptyList,
  listUsers: emptyList,
  listCutoffs: emptyList,
  async predict(_request, signal) {
    signal?.throwIfAborted()
    throw new Error('NEET prediction is unavailable in Phase 1.')
  },
}
