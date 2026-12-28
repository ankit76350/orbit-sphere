/**
 * Where a signed-in person belongs, from who-am-I (or the sign-in / verify answer, which is the
 * same shape).
 *
 * A platform user with no school goes to the platform area. Without this they would land on "Set up
 * your school": they belong to no school, so needsSchoolSetup is true for them. A platform user
 * who does belong to a school goes to it, like everybody else.
 */
export function homeFor(me) {
  if (me?.platformUser && me?.needsSchoolSetup) return '/platform'
  return '/school'
}

/** The words on the "go there" button for the same place. */
export function homeLabel(me) {
  return homeFor(me) === '/platform' ? 'Go to the platform' : 'Go to your school'
}
