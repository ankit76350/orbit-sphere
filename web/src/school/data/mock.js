// Sample data so the screens can be reviewed before they are wired to the backend.
// Every number here will later come from an API call.

export const school = {
  name: 'Sunrise Public School',
  city: 'Jaipur',
  academicYear: '2026-27',
}

export const user = { name: 'Priya Sharma', role: 'Principal', initials: 'PS' }

export const summary = {
  students: 1248,
  studentsNewThisMonth: 32,
  staff: 86,
  staffOnLeaveToday: 3,
  presentToday: 1172,
  feesCollected: 28_40_000,
  feesExpected: 42_50_000,
  feesOverdue: 6_10_000,
}

// Share of students present, Monday to Saturday of this week. Saturday is today.
export const attendanceWeek = [
  { day: 'Mon', present: 0.93 },
  { day: 'Tue', present: 0.95 },
  { day: 'Wed', present: 0.91 },
  { day: 'Thu', present: 0.96 },
  { day: 'Fri', present: 0.9 },
  { day: 'Sat', present: 0.94, today: true },
]

export const classesNeedingAttention = [
  { cls: 'Class 7-B', issue: 'Attendance not marked yet', kind: 'warn' },
  { cls: 'Class 10-A', issue: '6 students absent today', kind: 'bad' },
  { cls: 'Class 3-C', issue: 'Attendance not marked yet', kind: 'warn' },
]

export const enquiries = [
  { id: 'E-1041', name: 'Aarav Mehta', cls: 'Class 6', guardian: 'Rohit Mehta', phone: '98290 11223', stage: 'New', date: '24 Dec' },
  { id: 'E-1040', name: 'Diya Agarwal', cls: 'Nursery', guardian: 'Sneha Agarwal', phone: '94140 55678', stage: 'Visit booked', date: '24 Dec' },
  { id: 'E-1038', name: 'Kabir Singh', cls: 'Class 9', guardian: 'Manpreet Singh', phone: '99280 33441', stage: 'Form sent', date: '23 Dec' },
  { id: 'E-1036', name: 'Ira Sharma', cls: 'Class 1', guardian: 'Vikas Sharma', phone: '96360 77890', stage: 'Admitted', date: '22 Dec' },
  { id: 'E-1035', name: 'Reyansh Jain', cls: 'Class 4', guardian: 'Pooja Jain', phone: '98870 22110', stage: 'New', date: '22 Dec' },
]

export const today = [
  { time: '09:00', what: 'Class 10 Pre-board Maths exam', where: 'Hall A' },
  { time: '11:30', what: 'Parent meeting, Class 2-A', where: 'Room 12' },
  { time: '14:00', what: 'Staff meeting', where: 'Staff room' },
]

export const notices = [
  { title: 'Winter break from 26 Dec to 2 Jan', when: 'Sent yesterday' },
  { title: 'Fee for term 3 due by 10 Jan', when: 'Sent 3 days ago' },
]

export const students = [
  { id: 'S-2041', name: 'Aanya Gupta', cls: '8-A', roll: 12, guardian: 'Rakesh Gupta', phone: '98290 44321', fees: 'Paid', attendance: 0.97 },
  { id: 'S-2042', name: 'Arjun Verma', cls: '8-A', roll: 13, guardian: 'Suman Verma', phone: '94140 88770', fees: 'Overdue', attendance: 0.81 },
  { id: 'S-2043', name: 'Ishita Rao', cls: '8-B', roll: 4, guardian: 'Kiran Rao', phone: '99280 11009', fees: 'Paid', attendance: 0.95 },
  { id: 'S-2044', name: 'Mohammed Faiz', cls: '9-A', roll: 21, guardian: 'Asif Khan', phone: '96360 55221', fees: 'Due', attendance: 0.9 },
  { id: 'S-2045', name: 'Navya Joshi', cls: '9-A', roll: 22, guardian: 'Deepak Joshi', phone: '98870 90012', fees: 'Paid', attendance: 0.99 },
  { id: 'S-2046', name: 'Pranav Iyer', cls: '10-A', roll: 7, guardian: 'Lakshmi Iyer', phone: '94600 23456', fees: 'Paid', attendance: 0.88 },
  { id: 'S-2047', name: 'Sara Ali', cls: '10-B', roll: 15, guardian: 'Imran Ali', phone: '99290 67890', fees: 'Due', attendance: 0.93 },
  { id: 'S-2048', name: 'Vivaan Saxena', cls: '7-C', roll: 9, guardian: 'Anita Saxena', phone: '98280 12121', fees: 'Overdue', attendance: 0.76 },
]
