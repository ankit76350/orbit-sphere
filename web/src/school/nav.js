import {
  LayoutDashboard, Users, UserRound, CalendarCheck, BookOpen, Wallet,
  UserPlus, CalendarDays, Megaphone, Settings,
} from 'lucide-react'

// The school's own staff: principal, admin office, teachers. One entry per screen.
// `hint` is the one line a new user reads to understand what the screen is for.
export const base = '/school'

export const nav = [
  { to: `${base}`, end: true, label: 'Home', icon: LayoutDashboard, hint: 'What needs your attention today' },
  { to: `${base}/students`, label: 'Students', icon: Users, hint: 'Every student, their class and guardian' },
  { to: `${base}/staff`, label: 'Staff', icon: UserRound, hint: 'Teachers and other staff' },
  { to: `${base}/attendance`, label: 'Attendance', icon: CalendarCheck, hint: 'Mark and check daily attendance' },
  { to: `${base}/exams`, label: 'Exams', icon: BookOpen, hint: 'Exam schedules, marks and report cards' },
  { to: `${base}/fees`, label: 'Fees', icon: Wallet, hint: 'Collect fees and see who still owes' },
  { to: `${base}/admissions`, label: 'Admissions', icon: UserPlus, hint: 'Enquiries and new applications' },
  { to: `${base}/timetable`, label: 'Timetable', icon: CalendarDays, hint: 'Who teaches what, and when' },
  { to: `${base}/notices`, label: 'Notices', icon: Megaphone, hint: 'Messages to parents and staff' },
]

export const bottomNav = [
  { to: `${base}/settings`, label: 'Settings', icon: Settings, hint: 'School details and academic year' },
]
