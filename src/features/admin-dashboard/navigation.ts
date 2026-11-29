import { BookOpen, CalendarDays, ChartNoAxesCombined, ClipboardList, FileText, GraduationCap, LayoutDashboard, MessageSquare, Settings, Sparkles } from 'lucide-react'

export const adminPages = [
  { path: 'dashboard', title: 'Dashboard', icon: LayoutDashboard },
  { path: 'enquiries', title: 'Enquiries', icon: MessageSquare },
  { path: 'admissions', title: 'Admissions', icon: ClipboardList },
  { path: 'colleges', title: 'Colleges', icon: GraduationCap },
  { path: 'courses', title: 'Courses', icon: BookOpen },
  { path: 'neet-predictor', title: 'NEET Predictor', icon: Sparkles },
  { path: 'appointments', title: 'Appointments', icon: CalendarDays },
  { path: 'content', title: 'Content', icon: FileText },
  { path: 'reports', title: 'Reports', icon: ChartNoAxesCombined },
  { path: 'settings', title: 'Settings', icon: Settings },
]
