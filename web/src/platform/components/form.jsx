/** The small form pieces the platform area's own forms use. Tailwind only. */

export function Field({ label, hint, error, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {error
        ? <span className="text-xs text-red-700">{error}</span>
        : hint && <span className="text-xs text-gray-400">{hint}</span>}
    </label>
  )
}

/** A heading that splits a long form into parts a person can read one at a time. */
export function Section({ title, sub, children }) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {sub && <p className="text-sm text-gray-600">{sub}</p>}
      </div>
      {children}
    </section>
  )
}

export const inputClass =
  'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-orange-600 focus:ring-2 focus:ring-orange-100 autofill:shadow-[inset_0_0_0_1000px_#fff]'

export const submitClass =
  'w-full rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50'
