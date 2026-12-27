// The features a plan can include, mirroring the backend's FeatureCode list. Each row is
// [code, label, what it covers, what is counted for a usage limit (null when nothing is)].
export const featureCatalogue = [
  ['STUDENT_MANAGEMENT', 'Student management', 'Student records, guardians, enrolment and transfers.', 'ACTIVE_STUDENTS'],
  ['ACADEMICS', 'Academic structure', 'Classes, sections, subjects and the curriculum.', null],
  ['ATTENDANCE', 'Attendance', 'Daily and period attendance, with registers and shortfall reports.', null],
  ['TIMETABLE', 'Timetable', 'Period scheduling, teacher allocation and substitutions.', null],
  ['EXAMINATIONS', 'Examinations', 'Exam schedules, marks entry, grading and report cards.', null],
  ['HOMEWORK', 'Homework', 'Assignments set to a class, with submissions and marking.', null],
  ['FEE_MANAGEMENT', 'Fee management', 'Student fee structures, invoices, receipts and dues.', null],
  ['PAYROLL', 'Payroll', 'Salary structures, payslips and statutory deductions.', 'ACTIVE_STAFF'],
  ['STAFF_MANAGEMENT', 'Staff management', 'Staff records, departments, leave and performance reviews.', 'ACTIVE_STAFF'],
  ['ADMISSIONS_CRM', 'Admissions', 'Enquiries, follow-ups and the admission pipeline.', null],
  ['TRANSPORT', 'Transport', 'Routes, stops, vehicles, trips and travel attendance.', 'VEHICLES'],
  ['LIBRARY', 'Library', 'Catalogue, issues, returns and fines.', 'LIBRARY_TITLES'],
  ['HOSTEL', 'Hostel', 'Blocks, rooms, bed allocation and hostel attendance.', 'HOSTEL_BEDS'],
  ['MESS', 'Mess', 'Menus, meal plans and mess attendance.', null],
  ['HEALTH', 'Health', 'Health profiles, clinic visits, medication and alerts.', null],
  ['FRONT_OFFICE', 'Front office', 'Visitors, gate passes, enquiries and the call log.', null],
  ['INVENTORY', 'Inventory', 'Stock items, issues, returns and stock levels.', null],
  ['PROCUREMENT', 'Procurement', 'Vendors, purchase requests, orders and goods received.', null],
  ['FACILITIES', 'Facilities', 'Rooms and resources, bookings, inspections and maintenance.', null],
  ['NOTIFICATIONS', 'Notifications', 'Announcements and alerts to staff, students and guardians.', 'SMS_MESSAGES'],
  ['DOCUMENTS', 'Documents', 'Document storage, templates and issued certificates.', 'STORAGE_MEGABYTES'],
  ['GALLERY', 'Gallery', 'Photo albums and media shared with guardians.', 'STORAGE_MEGABYTES'],
  ['FEEDBACK', 'Feedback', 'Feedback campaigns, and the reporting channel to the principal.', null],
  ['STUDENT_LIFE', 'Student life', 'Houses, clubs, activities, achievements and discipline.', null],
]

export const featureByCode = Object.fromEntries(featureCatalogue.map((row) => [row[0], row]))

/** What a usage limit counts, in a word a person reads after the number. */
export const metricWord = {
  ACTIVE_STUDENTS: 'students',
  ACTIVE_STAFF: 'staff members',
  USER_ACCOUNTS: 'user accounts',
  VEHICLES: 'vehicles',
  HOSTEL_BEDS: 'beds',
  LIBRARY_TITLES: 'titles',
  STORAGE_MEGABYTES: 'MB',
  SMS_MESSAGES: 'messages',
}

/** What happens when a school reaches the limit. */
export const overagePolicies = [
  ['BLOCK', 'Stop at the limit'],
  ['WARN', 'Allow, but warn the school'],
  ['ALLOW', 'Allow, free of charge'],
  ['CHARGE', 'Allow, and charge for the extra'],
]
export const overageLabel = Object.fromEntries(overagePolicies)
