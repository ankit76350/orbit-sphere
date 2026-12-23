/**
 * How an address is built. No dependency on the screen list, and that is the point.
 *
 * These used to live in screens.js, which imports every page — and a page that needs to build a
 * link back to its list would then import screens.js, closing a cycle. It failed exactly the way
 * cycles do: `screens.js` began loading, reached its import of `SchoolDetail`, which ran
 * `screenPath(...)` at module level before `screens.js` had defined it, and threw
 * "Cannot access 'screenPath' before initialization". The bundler was happy; the runtime was not.
 *
 * A MODULE'S ADDRESS IS ONE SEGMENT, `surface-module`, and the submodule is the second.
 *
 * That is not a style choice. The dev server proxies `^/platform($|/)` and `^/schools($|/)` to
 * the backend, so a route like `/platform/plans/catalogue` would never reach the router — the
 * proxy would send it to the API and the browser would get a 404 from Spring. Joining the two
 * with a hyphen sidesteps it: `/platform-plans/catalogue` cannot match either anchor, now or
 * when a new API group appears.
 *
 * It also happens to map one segment per level of navigation: the side panel picks the first,
 * the navbar in the body picks the second, and anything deeper belongs to one row.
 */

export const moduleSlug = (surfaceId, moduleId) => `${surfaceId}-${moduleId}`

export const screenPath = (surfaceId, moduleId, submoduleId) =>
  `/${moduleSlug(surfaceId, moduleId)}/${submoduleId}`

/**
 * One named screen of a submodule — `/school-academics/timetable/view-timetable`.
 *
 * <p>A submodule that holds two jobs gets an address per job rather than a toggle with no address:
 * a link can then point at the one that is meant, and a reload comes back to it. The bare
 * submodule address redirects to whichever tab is declared the default.
 *
 * <p><b>The segment is static, which is what keeps it out of {@link detailPath}'s way.</b> React
 * Router ranks a literal segment above a dynamic one, so `view-timetable` can never be read as a
 * date — regardless of the order the routes are registered in.
 */
export const tabPath = (surfaceId, moduleId, submoduleId, segment) =>
  `${screenPath(surfaceId, moduleId, submoduleId)}/${segment}`

/** One row of a submodule, addressed by its own id. */
export const detailPath = (surfaceId, moduleId, submoduleId, id) =>
  `${screenPath(surfaceId, moduleId, submoduleId)}/${id}`

/**
 * A named JOB done to one row, at its own address — `/school-crm/inquiries/6ab.../start-application`.
 *
 * <p>Not a {@link childPath}: that addresses a thing the row CONTAINS and needs an id of its own.
 * This addresses something you DO to the row, so the segment is static and there is nothing after
 * it. React Router ranks a literal above a dynamic segment, so it can never be read as a child id.
 *
 * <p>It exists so a multi-step job is a page rather than a modal — reloadable, linkable, and with
 * a back button that means something. A modal that asks two questions loses both on a refresh.
 */
export const actionPath = (surfaceId, moduleId, submoduleId, id, segment) =>
  `${detailPath(surfaceId, moduleId, submoduleId, id)}/${segment}`

/**
 * One row INSIDE a detail, at its own address — a class's section, say.
 *
 * <p>Three levels is as deep as this goes, and that is a limit rather than an oversight: a
 * section belongs to a class belongs to a year, and the year is the tenant's, which the header
 * carries. Anything deeper would be addressing something that has no identity of its own.
 *
 * <p>The id is encoded because unlike a document id it is free text — a section may be called
 * "A", "Blue", or something with a space in it.
 */
export const childPath = (surfaceId, moduleId, submoduleId, id, segment, childId) =>
  `${detailPath(surfaceId, moduleId, submoduleId, id)}/${segment}/`
  + `${encodeURIComponent(childId)}`

/**
 * One row INSIDE a child, at its own address — an attendance register inside a section.
 *
 * <p>The one fourth level, added 2026-10-15. The note above said three was as deep as this goes,
 * because nothing deeper had an identity of its own; a register does — it is a document with an
 * id — and it belongs to a section on a date, so its page hangs off the section's.
 */
export const grandchildPath = (surfaceId, moduleId, submoduleId, id, segment, childId,
  innerSegment, grandchildId) =>
  `${childPath(surfaceId, moduleId, submoduleId, id, segment, childId)}/${innerSegment}/`
  + `${encodeURIComponent(grandchildId)}`

/**
 * Which surface an address is on, from the address alone.
 *
 * Here rather than in screens.js because that file imports every page, and the top bar needs
 * this — importing screens.js from a component in the shell is how the last cycle formed.
 * The first segment is `surface-module`, so the surface is everything before the hyphen.
 *
 * Returns null for an address that is on neither, like the not-found page.
 */
export function surfaceOf(pathname) {
  const slug = String(pathname).split('/')[1] ?? ''
  const surface = slug.split('-')[0]
  return surface === 'platform' || surface === 'school' || surface === 'global' ? surface : null
}
