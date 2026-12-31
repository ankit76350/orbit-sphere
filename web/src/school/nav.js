import {
  LayoutDashboard, Users, UserRound, CalendarCheck, BookOpen, Wallet,
  UserPlus, CalendarDays, Megaphone, Building2, Settings, KeyRound,
} from 'lucide-react'

// The school's own staff: principal, admin office, teachers. One entry per screen.
// `hint` is the one line a new user reads to understand what the screen is for.
//
// Every school URL carries the school's MongoDB id: /school/{schoolId}/students. `path` here is
// the part after that, and schoolPath() puts the two together once the id is known.
export const base = '/school'

export function schoolBase(schoolId) {
  return `${base}/${schoolId}`
}

export function schoolPath(schoolId, path = '') {
  return path ? `${schoolBase(schoolId)}/${path}` : schoolBase(schoolId)
}

export const nav = [
  { path: '', end: true, label: 'Home', icon: LayoutDashboard, hint: 'What needs your attention today' },
  { path: 'students', label: 'Students', icon: Users, hint: 'Every student, their class and guardian' },
  { path: 'staff', label: 'Staff', icon: UserRound, hint: 'Teachers and other staff' },
  { path: 'attendance', label: 'Attendance', icon: CalendarCheck, hint: 'Mark and check daily attendance' },
  { path: 'exams', label: 'Exams', icon: BookOpen, hint: 'Exam schedules, marks and report cards' },
  { path: 'fees', label: 'Fees', icon: Wallet, hint: 'Collect fees and see who still owes' },
  { path: 'admissions', label: 'Admissions', icon: UserPlus, hint: 'Enquiries and new applications' },
  { path: 'timetable', label: 'Timetable', icon: CalendarDays, hint: 'Who teaches what, and when' },
  { path: 'notices', label: 'Notices', icon: Megaphone, hint: 'Messages to parents and staff' },
]

export const bottomNav = [
  { path: 'access', label: 'Who can sign in', icon: KeyRound, hint: 'People who can use the school, and inviting staff' },
  { path: 'profile', label: 'School profile', icon: Building2, hint: 'Name, address, contact and web address' },
  { path: 'settings', label: 'Settings', icon: Settings, hint: 'Academic year and other preferences' },
]
