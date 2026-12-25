// Sample data for the parent screens until they are wired to the backend.

export const user = { name: 'Rakesh Gupta', role: 'Parent', initials: 'RG' }

export const school = { name: 'Sunrise Public School', city: 'Jaipur' }

export const children = [
  {
    id: 'S-2041', name: 'Aanya Gupta', cls: 'Class 8-A', roll: 12,
    attendanceThisMonth: 0.96, daysAbsent: 1,
    feeDue: 0, feeNextDate: '10 Jan 2027', feeNextAmount: 18_500,
    nextExam: { subject: 'Mathematics', date: 'Mon 5 Jan', time: '9:00 AM' },
  },
  {
    id: 'S-1180', name: 'Vihaan Gupta', cls: 'Class 4-B', roll: 8,
    attendanceThisMonth: 0.88, daysAbsent: 3,
    feeDue: 12_000, feeNextDate: 'Overdue since 15 Dec', feeNextAmount: 12_000,
    nextExam: { subject: 'English', date: 'Tue 6 Jan', time: '9:00 AM' },
  },
]

export const notices = [
  { title: 'Winter break from 26 Dec to 2 Jan', when: 'Yesterday' },
  { title: 'Fee for term 3 due by 10 Jan', when: '3 days ago' },
  { title: 'Annual day photos are up', when: '1 week ago' },
]
