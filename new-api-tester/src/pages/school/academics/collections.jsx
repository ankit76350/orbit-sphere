/**
 * THE RULE FOR A READ THAT JOINS COLLECTIONS — settled 2026-12-27, for every front end. When one
 * GET answers with data from two or more backend collections, the screen shows ONE SECTION PER
 * COLLECTION, never one blended card, in parent-first order: the thing that was opened on top,
 * then the rows that belong to it, then what those rows point at, and so on outward. Each section
 * is titled by what it is in plain words — Register, Child, Teacher — not by the collection's
 * name. Which collections a read touches, and in which order, is the list under that endpoint in
 * the backend module's README.
 *
 * A TABLE KEEPS ONE ROW PER RECORD and groups its columns in the same order. This is the header
 * row that names each group, placed above the row of column names.
 */
export function GroupHead({ groups }) {
  return (
    <tr>
      {groups.map(([name, span], index) => (
        <th key={index} colSpan={span} style={{ textAlign: 'center', borderBottom: 0, paddingBottom: 0 }}>
          {name}
        </th>
      ))}
    </tr>
  )
}
