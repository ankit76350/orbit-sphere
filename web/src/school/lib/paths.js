import { useParams } from 'react-router-dom'
import { schoolPath } from '../nav.js'

/** Inside the school area: a function that turns 'students' into /school/{schoolId}/students. */
export function useSchoolPath() {
  const { schoolId } = useParams()
  return (path = '') => schoolPath(schoolId, path)
}
