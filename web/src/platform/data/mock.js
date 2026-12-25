// Sample data for the platform screens until they are wired to /platform/** endpoints.

export const user = { name: 'Ankit Kumar', role: 'Platform admin', initials: 'AK' }

export const summary = {
  schools: 42,
  schoolsActive: 38,
  schoolsProvisioning: 2,
  subscriptionsExpiringSoon: 3,
  studentsAcrossSchools: 48_120,
  platformUsers: 6,
}

export const schools = [
  { id: 'SCH-041', name: 'Sunrise Public School', city: 'Jaipur', plan: 'Growth', students: 1248, status: 'Active', renews: '31 Mar 2027' },
  { id: 'SCH-040', name: 'Green Valley Academy', city: 'Udaipur', plan: 'Starter', students: 420, status: 'Active', renews: '15 Jan 2027' },
  { id: 'SCH-039', name: 'St. Mary\'s Convent', city: 'Ajmer', plan: 'Growth', students: 2110, status: 'Active', renews: '30 Jun 2027' },
  { id: 'SCH-038', name: 'Vidya Niketan', city: 'Kota', plan: 'Starter', students: 0, status: 'Setting up', renews: '—' },
  { id: 'SCH-037', name: 'Heritage International', city: 'Jodhpur', plan: 'Enterprise', students: 3380, status: 'Active', renews: '10 Jan 2027' },
  { id: 'SCH-036', name: 'Lotus Public School', city: 'Bikaner', plan: 'Growth', students: 960, status: 'Suspended', renews: '—' },
]
