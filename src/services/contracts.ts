import type { Admission, Appointment, College, Course, Enquiry, HistoricalCutoff, PredictionRequest, PredictionResult, User } from '@/types/domain'

export interface DataService {
  listColleges(signal?: AbortSignal): Promise<College[]>
  listCourses(signal?: AbortSignal): Promise<Course[]>
  listEnquiries(signal?: AbortSignal): Promise<Enquiry[]>
  listAppointments(signal?: AbortSignal): Promise<Appointment[]>
  listAdmissions(signal?: AbortSignal): Promise<Admission[]>
  listUsers(signal?: AbortSignal): Promise<User[]>
  listCutoffs(signal?: AbortSignal): Promise<HistoricalCutoff[]>
  predict(request: PredictionRequest, signal?: AbortSignal): Promise<PredictionResult[]>
}
