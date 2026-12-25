import { Hammer } from 'lucide-react'

/** Stands in for a screen that is not built yet, and says what will be there. */
export default function ComingSoon({ label, hint }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white mx-auto mt-10 flex max-w-md flex-col items-center px-8 py-12 text-center">
      <div className="grid size-12 place-items-center rounded-2xl bg-gray-50 text-gray-600">
        <Hammer size={22} />
      </div>
      <h2 className="mt-4 text-lg font-semibold">{label} is coming next</h2>
      <p className="mt-1 text-sm text-gray-600">{hint}. This screen is on the list and will be built once the home page is approved.</p>
    </div>
  )
}
