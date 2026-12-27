import { useCallback, useEffect, useState } from 'react'
import { useApi, useApiState } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Badge, Card, Empty, Field, Input } from '../../../components/ui/Kit.jsx'
import { GroupHead } from './collections.jsx'

/**
 * Attendance #10, on the Monthly register tab: the monthly register — one row per child who was in the
 * section in the range, with their counts and percentage.
 *
 * THE RANGE STARTS AS THE MONTH OF {@code date} (today, on the Monthly register tab), and both ends
 * can be changed.
 *
 * ONE SECTION PER COLLECTION — the section and its range on top, then one row per child with the
 * columns grouped placement · registers · marks · child, the order #10 reads them in.
 */

/** The first and last day of the month a YYYY-MM-DD date is in. */
const monthOf = (date) => {
  const [y, m] = date.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  return [`${y}-${String(m).padStart(2, '0')}-01`, `${y}-${String(m).padStart(2, '0')}-${String(last).padStart(2, '0')}`]
}

export default function SectionMonthlyRegister({ classDocsId, sectionNo, date }) {
  const { call } = useApi()
  const { environment, actingSubdomain, actingAcademicYear } = useApiState()
  const year = actingAcademicYear ?? ''
  const [from, setFrom] = useState(monthOf(date)[0])
  const [to, setTo] = useState(monthOf(date)[1])
  const [result, setResult] = useState(null)

  //! ONLY DATES WITH A VALUE are sent — empty means the year's own start or end.
  const query = { ...(from ? { from } : {}), ...(to ? { to } : {}) }

  const load = useCallback(async () => {
    if (!actingSubdomain || !year) return
    const answer = await call('section-attendance', {
      label: `Monthly register of ${sectionNo}`,
      pathParams: { year, classDocsId, sectionNo },
      query,
    })
    setResult(answer)
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [call, environment.id, actingSubdomain, year, classDocsId, sectionNo, from, to])

  useEffect(() => { load() }, [load])

  const data = result?.ok ? result.bodyJson : null

  return (
    <>
      {/* ONE SECTION PER COLLECTION, PARENT FIRST. #10 reads six — the year's range
          (academic_years), the section (school_classes), who was placed in it
          (student_academic_records), its registers (attendance_sessions), the marks
          (student_attendance_records) and the children's names (students). The section is what
          was opened, so it is the card on top with the range; the rest are one row per child
          below, columns grouped in that order. */}
      <Card
        title={data ? `${data.className ?? 'Class'} · section ${data.sectionNo}` : 'Section'}
        description="The section the register is for, and the range it covers. DAILY registers only; LATE counts as attended."
        action={<EndpointTag id="section-attendance" name="Monthly" pathParams={{ year, classDocsId, sectionNo }} query={query} />}
      >
        <div className="field-grid">
          <Field label="From" hint="Starts as the first of the month. Empty: the start of the year.">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To" hint="Starts as the last of the month. Before From is 400 INVALID_DATE_RANGE.">
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
        </div>
        {data ? (
          <p className="muted">
            <b>{data.from}</b> to <b>{data.to}</b> in {data.academicYear} · {data.registerCount} register day{data.registerCount === 1 ? '' : 's'} held · {data.studentCount} child{data.studentCount === 1 ? '' : 'ren'} placed
          </p>
        ) : null}
        {result && !result.ok ? (
          <pre className="resp-body">{result.bodyJson?.message ?? result.bodyText}</pre>
        ) : null}
      </Card>

      {data ? (
        <Card
          title={`Monthly register — ${data.studentCount} child${data.studentCount === 1 ? '' : 'ren'}`}
          description="One row per child who was in this section in the range: their placement, the registers held while they were in it, their marks, then who they are. A child is counted only against the days they were in the section."
        >
          {data.students.length === 0 ? (
            <Empty title="Nobody in this section in the range" description="No child's placement overlapped these dates." />
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <GroupHead groups={[['Placement', 2], ['Registers', 1], ['Marks', 5], ['Child', 2]]} />
                  <tr>
                    <th>Roll</th><th>Placed</th><th className="num">Days</th><th className="num">Marked</th>
                    <th className="num">Attended</th><th className="num">Not marked</th><th className="num">%</th><th>Breakdown</th>
                    <th>Name</th><th>Admission no</th>
                  </tr>
                </thead>
                <tbody>
                  {data.students.map((r) => (
                    <tr key={r.studentDocsId}>
                      <td className="mono">{r.rollNo ?? '—'}</td>
                      <td>
                        {r.placedFrom ? <span className="mono">from {r.placedFrom}</span> : <span className="muted">—</span>}
                        {r.placedUntil ? <div className="muted">left {r.placedUntil}</div> : null}
                      </td>
                      <td className="num">{r.registerDays}</td>
                      <td className="num">{r.markedDays}</td>
                      <td className="num">{r.attendedDays}</td>
                      <td className="num">{r.unmarkedDays}</td>
                      <td className="num">{r.attendancePercentage == null ? <span className="muted">—</span> : <b>{r.attendancePercentage}%</b>}</td>
                      <td>
                        {Object.entries(r.counts).filter(([, n]) => n > 0).map(([status, n]) => (
                          <span key={status}><Badge>{status}</Badge> {n} </span>
                        ))}
                      </td>
                      <td>{r.fullName ?? <span className="mono muted">{r.studentDocsId}</span>}</td>
                      <td className="mono">{r.admissionNo ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}
    </>
  )
}
