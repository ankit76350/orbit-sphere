import { Home, CalendarCheck, Wallet, BookOpen, CalendarDays, Megaphone, UserRound } from 'lucide-react'

// A parent or guardian, looking at their own children only.
export const base = '/parent'

export const nav = [
  { to: `${base}`, end: true, label: 'Home', icon: Home, hint: 'Your children at a glance' },
  { to: `${base}/attendance`, label: 'Attendance', icon: CalendarCheck, hint: 'Days present and absent' },
  { to: `${base}/fees`, label: 'Fees', icon: Wallet, hint: 'What is due and what you have paid' },
  { to: `${base}/results`, label: 'Exams & results', icon: BookOpen, hint: 'Exam dates and report cards' },
  { to: `${base}/timetable`, label: 'Timetable', icon: CalendarDays, hint: 'The week\'s classes' },
  { to: `${base}/notices`, label: 'Notices', icon: Megaphone, hint: 'Messages from the school' },
]

export const bottomNav = [
  { to: `${base}/profile`, label: 'My profile', icon: UserRound, hint: 'Your contact details' },
]
