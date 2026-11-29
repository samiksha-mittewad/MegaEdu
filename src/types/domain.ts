export interface College {
  id: string
  name: string
  city: string
  state: string
  ownership: 'government' | 'private' | 'deemed'
}

export interface Course {
  id: string
  name: string
  collegeId: string
  durationMonths: number
}

export interface Enquiry {
  id: string
  studentName: string
  email: string
  message: string
  status: 'new' | 'in-review' | 'closed'
  createdAt: string
}

export interface Appointment {
  id: string
  enquiryId: string
  startsAt: string
  status: 'requested' | 'confirmed' | 'cancelled' | 'completed'
}

export interface User {
  id: string
  name: string
  email: string
  role: 'student' | 'counsellor' | 'admin'
}

export interface Admission {
  id: string
  studentId: string
  courseId: string
  status: 'draft' | 'submitted' | 'accepted' | 'withdrawn'
}

export interface HistoricalCutoff {
  id: string
  collegeId: string
  courseId: string
  year: number
  round: string
  quota: string
  category: string
  openingRank: number
  closingRank: number
}

export interface PredictionRequest {
  rank: number
  year: number
  category: string
  quota: string
  domicileState?: string
}

export interface PredictionResult {
  collegeId: string
  courseId: string
  referenceCutoffId?: string
}
