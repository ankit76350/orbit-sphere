import { useCallback, useState } from 'react'
import { Info, Search, ShieldAlert } from 'lucide-react'
import { useApi, useApiState } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import { Badge, Button, Card, Empty, Field, Input } from '../../../components/ui/Kit.jsx'
import NoSchoolChosen from '../NoSchoolChosen.jsx'
import { GroupHead } from './collections.jsx'

/**
 * Who is free to cover: /school-academics/timetable/free-teachers
 *
 * ONE ENDPOINT — #12, the 07:40 question: a teacher is absent, who can take period 3?
 *
 * FREE MEANS "NOTHING ON THE TIMETABLE IN THIS WINDOW", NOT "AT WORK". Leave is not built and
 * nothing marks who teaches, so every staff member is checked — the page says so in a warning,
 * because it is the one thing about this answer that would mislead somebody acting on it.
 *
 * NOTHING IS DISABLED — a backwards window is 400 INVALID_TIME_WINDOW, worth being able to send.
 *
 * ONE SECTION PER COLLECTION (see collections.jsx): the day and the window on top
 * (daily_timetables), then the people (staff), each row with the day's counts first.
 */
export default function FreeTeachers() {
  const { call } = useApi()
  const { actingSubdomain, actingAcademicYear } = useApiState()
  const [date, setDate] = useState('')
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('09:45')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)

  const pathParams = { year: actingAcademicYear ?? '', date }
  //! ONLY THE TIMES THAT HAVE A VALUE are sent, so a missing one reaches 400 MISSING_PARAMETER.
  const query = {
    ...(startTime ? { startTime } : {}),
    ...(endTime ? { endTime } : {}),
  }

  const look = useCallback(async () => {
    setLoading(true)
    const answer = await call('get-free-teachers', { label: 'Who is free to cover', pathParams, query })
    setLoading(false)
    setResult(answer)
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [call, actingAcademicYear, date, startTime, endTime])

  if (!actingSubdomain) return <NoSchoolChosen what="Free teachers" />

  const answer = result?.ok ? result.bodyJson : null
  const rows = answer?.teachers ?? []

  return (
    <>
      <Card
        title="Who is free to cover"
        description="Everybody with nothing on the timetable during one window of one date, least busy first."
        action={
          <div className="btn-row">
            <EndpointTag id="get-free-teachers" name="Find" pathParams={pathParams} query={query} />
            <Button look="primary" icon={Search} busy={loading} onClick={look}>Find</Button>
          </div>
        }
      >
        <div className="field-grid">
          <Field label="Date" hint="A holiday answers 404 NOT_A_WORKING_DAY; a working day with nothing written answers 404 TIMETABLE_NOT_FOUND.">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="From" hint="HH:mm. Must be before To, or it is 400 INVALID_TIME_WINDOW. Empty is 400 MISSING_PARAMETER.">
            <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </Field>
          <Field label="To" hint="A period that ends exactly at From, or starts exactly at To, does not count as busy.">
            <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </Field>
        </div>
        <p className="muted">
          <ShieldAlert size={12} /> <b>Free does not mean at work.</b> Leave is not built, and
          nothing marks which staff teach — so every staff member is checked, and somebody on leave
          reads as free. Check before you send them to a classroom.
        </p>
      </Card>

      {result && !answer ? (
        <Card title={result.bodyJson?.code ?? `The server answered ${result.status}`}
          action={<Badge>{result.status}</Badge>}>
          <pre className="resp-body">{result.bodyJson?.message ?? result.bodyText}</pre>
        </Card>
      ) : null}

      {answer ? (
        <>
          {/* ONE SECTION PER COLLECTION, PARENT FIRST — #12 reads the day (daily_timetables) and
              then every staff member of the school (staff). The day and the window were asked
              about, so they are on top; the people are the rows below, each with what the day's
              timetable holds for them first and who they are second. */}
          <Card
            title={`The day — ${answer.date}`}
            description="The window checked against the day's timetable."
          >
            <div className="table-scroll">
              <table className="data-table">
                <tbody>
                  <tr><th>Date</th><td><span className="mono">{answer.date}</span> in <span className="mono">{answer.academicYear}</span></td></tr>
                  <tr><th>Timetable</th><td><span className="mono muted">{answer.dailyTimetableDocsId}</span></td></tr>
                  <tr><th>Window</th><td>{answer.startTime} to {answer.endTime}</td></tr>
                  <tr><th>Free</th><td><b>{answer.freeCount}</b> of {answer.staffCount} staff</td></tr>
                </tbody>
              </table>
            </div>
          </Card>

          <Card
            title={`Staff — ${answer.freeCount} free`}
            description="Least busy first. The counts are the whole day, so you can weigh free against already busy."
          >
            {rows.length === 0 ? (
              <Empty title="Nobody is free" description="Every staff member has a period overlapping this window." />
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <GroupHead groups={[['On the timetable', 2], ['Staff', 2]]} />
                    <tr>
                      <th className="num">Periods today</th>
                      <th className="num">Lessons today</th>
                      <th>Name</th>
                      <th>Employee no</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((one) => (
                      <tr key={one.staffDocsId}>
                        <td className="num">{one.periodCount}</td>
                        <td className="num">{one.lessonCount}</td>
                        <td>{one.fullName}<div className="mono muted">{one.staffDocsId}</div></td>
                        <td className="mono">{one.employeeNo ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="muted"><Info size={12} /> {answer.nextStep}</p>
          </Card>
        </>
      ) : null}
    </>
  )
}
