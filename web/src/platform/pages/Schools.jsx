import SchoolsList from '../components/SchoolsList.jsx'

/** Every school on the platform (core G1). The list itself is shared with the Plans page's Schools tab. */
export default function Schools() {
  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-2xl font-semibold tracking-tight">Schools</h2>
      <SchoolsList />
    </div>
  )
}
