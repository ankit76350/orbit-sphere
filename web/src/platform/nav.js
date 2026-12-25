import { LayoutDashboard, School, Package, CreditCard, ShieldCheck, Settings } from 'lucide-react'

// Our own team: the people who run the platform and look after every school on it.
export const base = '/platform'

export const nav = [
  { to: `${base}`, end: true, label: 'Home', icon: LayoutDashboard, hint: 'How the platform is doing today' },
  { to: `${base}/schools`, label: 'Schools', icon: School, hint: 'Every school on the platform' },
  { to: `${base}/plans`, label: 'Plans', icon: Package, hint: 'What we sell and what each plan includes' },
  { to: `${base}/subscriptions`, label: 'Subscriptions', icon: CreditCard, hint: 'Which school is on which plan, and until when' },
  { to: `${base}/users`, label: 'Platform users', icon: ShieldCheck, hint: 'Our team members who can sign in here' },
]

export const bottomNav = [
  { to: `${base}/settings`, label: 'Settings', icon: Settings, hint: 'Platform-wide settings' },
]
