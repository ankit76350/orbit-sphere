import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ChevronRight, Pencil, Plus, RefreshCw, Send, UserPlus } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { useApi, useApiState } from '../../../api/apiContext.js'
import EndpointTag from '../../../components/EndpointTag.jsx'
import Select from '../../../components/ui/Select.jsx'
import { Badge, Button, Card, Field, Input, Modal } from '../../../components/ui/Kit.jsx'
import NoSchoolChosen from '../NoSchoolChosen.jsx'
import { detailPath, grandchildPath } from '../../../paths.js'
import { readableDateTime } from '../../../lib/dates.js'
import { GroupHead } from './collections.jsx'

/**
 * One exam, on its own page: /school-academics/exams/{termId}/exams/{examId}
 *
 * FOUR ENDPOINTS — #7 reads the exam: its facts, its papers per status and its marks per status.
 * #2 fixes it: Edit opens a modal, the boxes on one side and the request on the other. #8 adds a
 * paper — one subject for one or more sections at one date and time. #11 is the datesheet — every
 * paper, with filters for a class, a section, a day and a status — and it reloads after each add.
 *
 * ONLY WHAT WAS CHANGED IS SENT, with the exam's version. Sending nothing else is 400
 * NOTHING_TO_UPDATE, a stale version is 409 CONCURRENT_MODIFICATION, and a new term while the exam
 * has papers is 409 EXAM_HAS_PAPERS. Nothing is disabled.
 *
 * ONE SECTION PER COLLECTION, PARENT FIRST (see collections.jsx). #7 joins six, so it is five
 * cards — exam, term, scheme, papers, marks — rather than one; the datesheet, candidate and
 * mark-entry tables keep one row per record with their columns grouped the same way.
 */
export default function ExamDetail() {
  const { call } = useApi()
  const { environment, actingSubdomain, actingAcademicYear } = useApiState()
  const navigate = useNavigate()
  const { id: termId, examId } = useParams()
  const year = actingAcademicYear ?? ''

  const [data, setData] = useState(null)
  const [problem, setProblem] = useState(null)
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [addingCandidates, setAddingCandidates] = useState(false)
  const [adding, setAdding] = useState(false)
  //! THE DATESHEET (#11) AND ITS FILTERS. An empty filter sends nothing.
  const [sheet, setSheet] = useState(null)
  const [sheetProblem, setSheetProblem] = useState(null)
  const [classes, setClasses] = useState([])
  const [filterClass, setFilterClass] = useState('')
  const [filterSection, setFilterSection] = useState('')
  const [filterDate, setFilterDate] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  //! THE CANDIDATE LIST (#44) AND ITS FILTERS. An empty filter sends nothing.
  const [candidates, setCandidates] = useState(null)
  const [candidatesProblem, setCandidatesProblem] = useState(null)
  const [candClass, setCandClass] = useState('')
  const [candSection, setCandSection] = useState('')
  const [candStatus, setCandStatus] = useState('')
  const [candReason, setCandReason] = useState('')
  const [debarring, setDebarring] = useState(null)
  //! MARK ENTRY (#26) — where every paper is with its marks. Only-pending is off by default.
  const [markEntry, setMarkEntry] = useState(null)
  const [markEntryProblem, setMarkEntryProblem] = useState(null)
  const [onlyPending, setOnlyPending] = useState(false)
  const [readmitting, setReadmitting] = useState(null)
  const [removing, setRemoving] = useState(null)

  const load = useCallback(async () => {
    if (!actingSubdomain || !year) return
    setLoading(true)
    const answer = await call('get-exam', { label: 'One exam', pathParams: { year, examDocsId: examId ?? '' } })
    setLoading(false)
    if (answer.ok) { setData(answer.bodyJson); setProblem(null) } else { setData(null); setProblem(answer) }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [call, environment.id, actingSubdomain, year, examId])

  useEffect(() => { load() }, [load])

  const sheetQuery = useMemo(() => {
    const out = {}
    if (filterClass) out.classDocsId = filterClass
    if (filterSection) out.sectionNo = filterSection
    if (filterDate) out.date = filterDate
    if (filterStatus) out.status = filterStatus
    return out
  }, [filterClass, filterSection, filterDate, filterStatus])

  const loadSheet = useCallback(async () => {
    if (!actingSubdomain || !year) return
    const answer = await call('exam-datesheet', { label: 'The datesheet', pathParams: { year, examDocsId: examId ?? '' }, query: sheetQuery })
    if (answer.ok) { setSheet(answer.bodyJson); setSheetProblem(null) } else { setSheet(null); setSheetProblem(answer) }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [call, environment.id, actingSubdomain, year, examId, sheetQuery])

  useEffect(() => { loadSheet() }, [loadSheet])

  const candidateQuery = useMemo(() => {
    const out = {}
    if (candClass) out.classDocsId = candClass
    if (candSection) out.sectionNo = candSection
    if (candStatus) out.status = candStatus
    if (candReason) out.debarmentReason = candReason
    return out
  }, [candClass, candSection, candStatus, candReason])

  const loadCandidates = useCallback(async () => {
    if (!actingSubdomain || !year) return
    const answer = await call('list-exam-candidates', { label: 'The candidate list', pathParams: { year, examDocsId: examId ?? '' }, query: candidateQuery })
    if (answer.ok) { setCandidates(answer.bodyJson); setCandidatesProblem(null) } else { setCandidates(null); setCandidatesProblem(answer) }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [call, environment.id, actingSubdomain, year, examId, candidateQuery])

  useEffect(() => { loadCandidates() }, [loadCandidates])

  const markEntryQuery = useMemo(() => (onlyPending ? { pending: 'true' } : {}), [onlyPending])

  const loadMarkEntry = useCallback(async () => {
    if (!actingSubdomain || !year) return
    const answer = await call('exam-mark-entry', { label: 'Mark entry', pathParams: { year, examDocsId: examId ?? '' }, query: markEntryQuery })
    if (answer.ok) { setMarkEntry(answer.bodyJson); setMarkEntryProblem(null) } else { setMarkEntry(null); setMarkEntryProblem(answer) }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [call, environment.id, actingSubdomain, year, examId, markEntryQuery])

  useEffect(() => { loadMarkEntry() }, [loadMarkEntry])


  //! THE YEAR'S CLASSES, for the datesheet's class filter.
  useEffect(() => {
    if (!actingSubdomain || !year) return undefined
    let live = true
    call('list-school-classes', { label: `Classes in ${year}`, pathParams: { year }, query: { page: '0', size: '100' } })
      .then((answer) => { if (live) setClasses(answer.ok ? (answer.bodyJson?.content ?? []) : []) })
    return () => { live = false }
  }, [call, actingSubdomain, year])

  if (!actingSubdomain) return <NoSchoolChosen what="Exams" />

  const exam = data?.exam

  return (
    <div className="page stack">
      <div className="toolbar">
        <div>
          <h1 className="page-title">{exam?.name ?? 'Exam'}</h1>
          <p className="muted">{exam ? `${exam.termName ?? exam.termDocsId} · ${exam.examType}` : examId}</p>
        </div>
        <span className="toolbar-spacer" />
        <Button icon={ArrowLeft} onClick={() => navigate(detailPath('school', 'academics', 'exams', termId ?? ''))}>
          {exam?.termName ?? 'Term'}
        </Button>
        <EndpointTag id="get-exam" name="Exam" pathParams={{ year, examDocsId: examId }} />
        <Button icon={RefreshCw} onClick={() => { load(); loadSheet(); loadCandidates(); loadMarkEntry() }} busy={loading}>Refresh</Button>
        <Button icon={Pencil} onClick={() => setEditing(true)}>Edit</Button>
        <Button icon={Send} onClick={() => setPublishing(true)}>Publish</Button>
      </div>

      {problem ? (
        <Card title={problem.bodyJson?.code ?? `The server answered ${problem.status}`}>
          <pre className="resp-body">{problem.bodyJson?.message ?? problem.bodyText}</pre>
        </Card>
      ) : null}

      {exam ? (
        <>
          {/* ONE SECTION PER COLLECTION, PARENT FIRST — #7 reads six: the year (only to exist),
              the exam (exams), its term (academic_terms), its grading scheme (grading_schemes),
              its papers per status (exam_schedules) and its marks per status (student_marks).
              The exam was opened, so it is on top; the rest follow in the README's order. */}
          <Card title="Exam" description="The exam as stored. The term and scheme it points at are the two cards below.">
            <div className="table-scroll">
              <table className="data-table">
                <tbody>
                  <tr><th>Name</th><td><b>{exam.name}</b></td></tr>
                  <tr><th>Type</th><td>{exam.examType}</td></tr>
                  <tr><th>Dates</th><td><span className="mono">{exam.startDate}</span> to <span className="mono">{exam.endDate}</span></td></tr>
                  <tr><th>Weight</th><td>{exam.weightPercent != null ? `${exam.weightPercent}%` : <span className="muted">not weighted</span>}</td></tr>
                  <tr><th>Status</th><td><Badge>{exam.status}</Badge></td></tr>
                  <tr><th>Term id</th><td className="mono muted">{exam.termDocsId}</td></tr>
                  <tr><th>Grading scheme id</th><td className="mono muted">{exam.gradingSchemeDocsId ?? '—'}</td></tr>
                  <tr><th>Version</th><td className="mono">{exam.version}</td></tr>
                  <tr><th>Id</th><td className="mono muted">{exam.examDocsId}</td></tr>
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Term" description="The term the exam sits in — its name, read by the exam's term id. The id alone shows if the term has gone.">
            <p>{exam.termName ? <b>{exam.termName}</b> : <span className="muted">no term of that id any more</span>} <span className="mono muted">{exam.termDocsId}</span></p>
          </Card>

          <Card title="Grading scheme" description="The scheme the exam grades on, when it has one.">
            <p>{exam.gradingSchemeName
              ? <><b>{exam.gradingSchemeName}</b> <span className="mono muted">{exam.gradingSchemeDocsId}</span></>
              : <span className="muted">none — the exam names no scheme</span>}</p>
          </Card>

          <Card title={`Papers — ${data.paperTotal}`} description="Every paper of the exam, by status.">
            <p>
              {Object.entries(data.papersByStatus).map(([status, count]) => (
                <span key={status}><Badge>{status}</Badge> {count}{'  '}</span>
              ))}
            </p>
          </Card>

          <Card title={`Marks — ${data.markTotal}`} description="Every mark entered for the exam, by status.">
            <p>
              {Object.entries(data.marksByStatus).map(([status, count]) => (
                <span key={status}><Badge>{status}</Badge> {count}{'  '}</span>
              ))}
            </p>
          </Card>

          <Card
            title={sheet ? `Datesheet — ${sheet.paperCount} paper${sheet.paperCount === 1 ? '' : 's'}` : 'Datesheet'}
            description="Every paper, by date, time, class and section. Cancelled papers show unless the status filter leaves them out."
            action={(
              <>
                <EndpointTag id="exam-datesheet" name="Datesheet" pathParams={{ year, examDocsId: examId }} query={sheetQuery} />{' '}
                <Button look="primary" icon={Plus} onClick={() => setAdding(true)}>Add a paper</Button>
              </>
            )}
          >
            <div className="field-grid">
              <Field label="Class">
                <Select value={filterClass} options={['', ...classes.map((one) => ({ value: one.schoolClassId, label: one.name }))]} onChange={setFilterClass} />
              </Field>
              <Field label="Section" hint="Ignoring case.">
                <Input value={filterSection} placeholder="A" onChange={(e) => setFilterSection(e.target.value)} />
              </Field>
              <Field label="Day">
                <Input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} />
              </Field>
              <Field label="Status">
                <Select value={filterStatus} options={['', 'DRAFT', 'SCHEDULED', 'PUBLISHED', 'COMPLETED', 'CANCELLED']} onChange={setFilterStatus} />
              </Field>
            </div>
            {sheet ? (
              <p className="muted">Exam: <b>{sheet.examName}</b> · <span className="mono">{sheet.startDate}</span> to <span className="mono">{sheet.endDate}</span></p>
            ) : null}
            {sheetProblem ? (
              <pre className="resp-body">{sheetProblem.bodyJson?.message ?? sheetProblem.bodyText}</pre>
            ) : !sheet || sheet.papers.length === 0 ? (
              <p className="muted">No papers{Object.keys(sheetQuery).length ? ' match' : ' yet. Add a paper with the button above'}.</p>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    {/* ONE ROW PER PAPER, COLUMNS GROUPED BY COLLECTION in the order #11 reads
                        them: the paper (exam_schedules), the class and subject names
                        (school_classes), the rooms (rooms), the invigilators (staff). */}
                    <GroupHead groups={[['Paper', 6], ['Class', 2], ['Rooms', 1], ['Invigilators', 1], ['', 1]]} />
                    <tr><th>Date</th><th>Time</th><th>Section</th><th>Part</th><th>Marks</th><th>Status</th><th>Class</th><th>Subject</th><th>Rooms (seats)</th><th>Invigilators</th><th /></tr>
                  </thead>
                  <tbody>
                    {sheet.papers.map((one) => (
                      <tr key={one.examScheduleDocsId}>
                        <td className="mono">{one.examDate}</td>
                        <td className="mono">{one.startTime}–{one.endTime}</td>
                        <td>{one.sectionNo}</td>
                        <td>{one.componentName ?? <span className="muted">whole subject</span>}</td>
                        <td>{one.maximumMarks}{one.passingMarks != null ? ` (pass ${one.passingMarks})` : ''}</td>
                        <td><Badge tone={one.status === 'CANCELLED' ? 'bad' : undefined}>{one.status}</Badge></td>
                        <td>{one.className ?? one.classDocsId}</td>
                        <td>{one.subjectName ?? one.subjectCode}<div className="mono muted">{one.subjectCode}</div></td>
                        <td>
                          {one.rooms.length === 0 ? <span className="muted">no rooms yet</span> : one.rooms.map((r) => (
                            <div key={r.roomDocsId}>
                              <b>{r.roomName ?? r.roomDocsId}</b> · {r.seatCount == null ? 'seats not given' : `${r.seatCount} seat${r.seatCount === 1 ? '' : 's'} for the sitting`}
                            </div>
                          ))}
                          {one.rooms.length > 1 ? <div className="muted">{one.totalSeats} seats in all, for the sitting</div> : null}
                        </td>
                        <td>
                          {one.rooms.length === 0 ? <span className="muted">—</span> : one.rooms.map((r) => (
                            <div key={r.roomDocsId}>
                              {r.invigilators.length ? r.invigilators.map((i) => i.fullName ?? i.staffDocsId).join(', ') : <span className="muted">nobody yet</span>}
                            </div>
                          ))}
                        </td>
                        <td>
                          <Button icon={ChevronRight}
                            onClick={() => navigate(grandchildPath('school', 'academics', 'exams', termId ?? '', 'exams', examId ?? '', 'papers', one.examScheduleDocsId))}>
                            Open
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card
            title={candidates ? `Candidates — ${candidates.total}` : 'Candidates'}
            description="The children allowed to sit this exam, in class, section and roll order. The totals are for the class and section chosen, before the status and reason filters."
            action={(
              <>
                <EndpointTag id="list-exam-candidates" name="Candidates" pathParams={{ year, examDocsId: examId }} query={candidateQuery} />{' '}
                <Button icon={UserPlus} onClick={() => setAddingCandidates(true)}>Add candidates</Button>
              </>
            )}
          >
            <div className="field-grid">
              <Field label="Class" hint="Another id typed in the URL is 404 CLASS_NOT_FOUND.">
                <Select value={candClass} options={['', ...classes.map((one) => ({ value: one.schoolClassId, label: one.name }))]} onChange={setCandClass} />
              </Field>
              <Field label="Section" hint="Ignoring case.">
                <Input value={candSection} placeholder="A" onChange={(e) => setCandSection(e.target.value)} />
              </Field>
              <Field label="Status">
                <Select value={candStatus} options={['', 'ELIGIBLE', 'DEBARRED']} onChange={setCandStatus} />
              </Field>
              <Field label="Debarred for" hint="DEBARRED + FEES_DUE is the fee defaulters.">
                <Select value={candReason} options={['', 'FEES_DUE', 'ATTENDANCE_SHORTAGE', 'DISCIPLINARY', 'DOCUMENTS_PENDING', 'OTHER']} onChange={setCandReason} />
              </Field>
            </div>
            {candidates ? (
              <p className="muted">Exam: <b>{candidates.examName}</b></p>
            ) : null}
            {candidatesProblem ? (
              <pre className="resp-body">{candidatesProblem.bodyJson?.message ?? candidatesProblem.bodyText}</pre>
            ) : !candidates ? null : (
              <>
                <p>
                  <Badge>ELIGIBLE</Badge> {candidates.eligibleCount}{'  '}
                  <Badge>DEBARRED</Badge> {candidates.debarredCount}
                  {Object.entries(candidates.debarredByReason).filter(([, count]) => count > 0).map(([reason, count]) => (
                    <span key={reason} className="muted">{'  '}{reason} {count}</span>
                  ))}
                  {candidates.listedCount !== candidates.total ? <span className="muted">{'  '}· {candidates.listedCount} listed</span> : null}
                </p>
                {candidates.candidates.length === 0 ? (
                  <p className="muted">No candidates{Object.keys(candidateQuery).length ? ' match' : ' yet. Add them with the button above, one section at a time'}.</p>
                ) : (
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        {/* ONE ROW PER CANDIDATE, COLUMNS GROUPED BY COLLECTION in the order #44 reads
                            them: the class (school_classes), the candidate row (exam_candidates), the
                            record they were added with (student_academic_records), the child (students). */}
                        <GroupHead groups={[['Class', 1], ['Candidate', 2], ['Placement', 2], ['Child', 2], ['', 1]]} />
                        <tr><th>Class</th><th>Status</th><th>History</th><th>Section</th><th>Roll</th><th>Name</th><th>Admission no.</th><th /></tr>
                      </thead>
                      <tbody>
                        {candidates.candidates.map((one) => (
                          <tr key={one.examCandidateDocsId}>
                            <td>{one.className ?? one.classDocsId ?? '—'}</td>
                            <td>
                              <Badge>{one.status}</Badge>
                              {one.debarmentReason ? <div className="muted">{one.debarmentReason}{one.debarmentNote ? ` — ${one.debarmentNote}` : ''}</div> : null}
                            </td>
                            <td>
                              {(one.statusChanges ?? []).map((change, index) => (
                                <div key={index} className="muted">{change.status}{change.reason ? ` (${change.reason})` : ''} · {readableDateTime(change.changedAt)}</div>
                              ))}
                            </td>
                            <td>{one.sectionNo ?? '—'}</td>
                            <td>{one.rollNo ?? '—'}</td>
                            <td>{one.fullName ?? one.studentDocsId}</td>
                            <td>{one.admissionNo ?? '—'}</td>
                            <td>
                              <div className="picker-pair">
                                <Button onClick={() => setDebarring(one)}>Debar</Button>
                                <Button onClick={() => setReadmitting(one)}>Let back in</Button>
                                <Button onClick={() => setRemoving(one)}>Remove</Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </Card>


          <Card
            title={markEntry ? `Mark entry — ${markEntry.pendingCount} of ${markEntry.paperCount} paper${markEntry.paperCount === 1 ? '' : 's'} pending` : 'Mark entry'}
            description="Where every paper is with its marks — the exam office's “who hasn't entered marks”. Pending: a hall not closed, marks missing, or marks entered but not published."
            action={<EndpointTag id="exam-mark-entry" name="Mark entry" pathParams={{ year, examDocsId: examId }} query={markEntryQuery} />}
          >
            <label><input type="checkbox" checked={onlyPending} onChange={() => setOnlyPending((old) => !old)} /> Only the papers still pending</label>
            {markEntryProblem ? (
              <pre className="resp-body">{markEntryProblem.bodyJson?.message ?? markEntryProblem.bodyText}</pre>
            ) : !markEntry ? null : (
              <>
                <p>
                  {Object.entries(markEntry.byStage).filter(([, count]) => count > 0).map(([stage, count]) => (
                    <span key={stage}><Badge>{stage}</Badge> {count}{'  '}</span>
                  ))}
                </p>
                {markEntry.papers.length === 0 ? (
                  <p className="muted">{onlyPending ? 'Nothing is pending.' : 'No papers yet.'}</p>
                ) : (
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        {/* TWO COLLECTIONS: the paper (exam_schedules), then its marks counted per status
                            (student_marks). The stage is worked out from both. */}
                        <GroupHead groups={[['Paper', 5], ['Marks', 5], ['', 2]]} />
                        <tr><th>Date</th><th>Class</th><th>Section</th><th>Subject</th><th>Paper</th><th>Sat</th><th>Entered</th><th>Not entered</th><th>Draft</th><th>Published</th><th>Stage</th><th /></tr>
                      </thead>
                      <tbody>
                        {markEntry.papers.map((one) => (
                          <tr key={one.examScheduleDocsId}>
                            <td className="mono">{one.examDate} {one.startTime}</td>
                            <td>{one.className ?? one.classDocsId}</td>
                            <td>{one.sectionNo}</td>
                            <td>{one.subjectName ?? one.subjectCode}{one.componentName ? <div className="muted">{one.componentName}</div> : null}</td>
                            <td><Badge>{one.status}</Badge></td>
                            <td>{one.sat}</td>
                            <td>{one.entered}</td>
                            <td>{one.notEntered ? <b>{one.notEntered}</b> : 0}</td>
                            <td>{one.draft}</td>
                            <td>{one.published}</td>
                            <td><Badge>{one.stage}</Badge>{one.pending ? <div className="muted">pending</div> : null}</td>
                            <td>
                              <Button icon={ChevronRight}
                                onClick={() => navigate(grandchildPath('school', 'academics', 'exams', termId ?? '', 'exams', examId ?? '', 'papers', one.examScheduleDocsId))}>
                                Open
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </Card>

        </>
      ) : null}

      {adding && exam ? (
        <AddPaper
          year={year}
          exam={exam}
          onClose={() => setAdding(false)}
          onAdded={() => { setAdding(false); load(); loadSheet() }}
        />
      ) : null}

      {removing ? (
        <RemoveCandidate
          year={year}
          candidate={removing}
          onClose={() => setRemoving(null)}
          onRemoved={() => { setRemoving(null); loadCandidates() }}
        />
      ) : null}

      {readmitting ? (
        <ReadmitCandidate
          year={year}
          candidate={readmitting}
          onClose={() => setReadmitting(null)}
          onReadmitted={() => { setReadmitting(null); loadCandidates() }}
        />
      ) : null}

      {debarring ? (
        <DebarCandidate
          year={year}
          candidate={debarring}
          onClose={() => setDebarring(null)}
          onDebarred={() => { setDebarring(null); loadCandidates() }}
        />
      ) : null}

      {addingCandidates && exam ? (
        <AddCandidates year={year} exam={exam} onClose={() => { setAddingCandidates(false); loadCandidates() }} />
      ) : null}

      {publishing && exam ? (
        <PublishExam
          year={year}
          exam={exam}
          onClose={() => setPublishing(false)}
          onPublished={() => { setPublishing(false); load(); loadSheet() }}
        />
      ) : null}

      {editing && exam ? (
        <EditExam
          year={year}
          exam={exam}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); load() }}
        />
      ) : null}
    </div>
  )
}

/**
 * Removing a child added by mistake — #49. Open on every row, so 409 CANDIDATE_HAS_RECORDS can be
 * seen for a child who already has a hall entry or a mark. The version goes in ?version=.
 */
function RemoveCandidate({ year, candidate, onClose, onRemoved }) {
  const { call } = useApi()
  const [version, setVersion] = useState(String(candidate.version ?? ''))
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  // An empty box sends no ?version=, so 400 MISSING_PARAMETER can be seen.
  const query = version === '' ? {} : { version }

  const send = async () => {
    setSending(true)
    const answer = await call('remove-exam-candidate', { label: 'Remove a candidate', pathParams: { year, examCandidateDocsId: candidate.examCandidateDocsId }, query })
    setSending(false)
    setResult(answer)
    if (answer.ok) onRemoved()
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Remove ${candidate.fullName ?? candidate.studentDocsId}`}
      description="For a child added by mistake. Refused once they have a hall entry or a mark in this exam — debar them instead."
      endpoint={<EndpointTag id="remove-exam-candidate" name="Remove" look="primary" pathParams={{ year, examCandidateDocsId: candidate.examCandidateDocsId }} />}
      previewLabel="QUERY THAT WILL BE SENT"
      preview={query}
      footer={<Button look="primary" onClick={send} busy={sending}>Remove</Button>}
    >
      <p className="muted">
        {candidate.className ?? ''} {candidate.sectionNo ?? ''} · roll {candidate.rollNo ?? '—'} · now <b>{candidate.status}</b>.
      </p>
      <div className="field-grid">
        <Field label="The candidate's version" required hint="Filled from the list. Change it to see 409 CONCURRENT_MODIFICATION; empty it to see 400 MISSING_PARAMETER.">
          <Input value={version} onChange={(e) => setVersion(e.target.value)} />
        </Field>
      </div>
      {result && !result.ok ? (
        <div className="resp">
          <div className="resp-head"><span className="resp-status" data-ok="false">{result.bodyJson?.code ?? result.status}</span></div>
          <pre className="resp-body">{result.bodyJson?.message ?? result.bodyText}</pre>
        </div>
      ) : null}
    </Modal>
  )
}

/**
 * Letting a debarred child back in — #46. Open on every row, eligible ones too, so 409
 * CANDIDATE_NOT_DEBARRED can be seen.
 */
function ReadmitCandidate({ year, candidate, onClose, onReadmitted }) {
  const { call } = useApi()
  const [note, setNote] = useState('')
  const [version, setVersion] = useState(String(candidate.version ?? ''))
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  // An empty box sends nothing rather than "".
  const body = {
    ...(note ? { note } : {}),
    version: version === '' ? undefined : Number(version),
  }

  const send = async () => {
    setSending(true)
    const answer = await call('readmit-exam-candidate', { label: 'Let a candidate back in', pathParams: { year, examCandidateDocsId: candidate.examCandidateDocsId }, body })
    setSending(false)
    setResult(answer)
    if (answer.ok) onReadmitted(answer.bodyJson)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Let ${candidate.fullName ?? candidate.studentDocsId} back in`}
      description="They are back on the register of every paper still to come. A paper completed while they were debarred stays missed."
      endpoint={<EndpointTag id="readmit-exam-candidate" name="Let back in" look="primary" pathParams={{ year, examCandidateDocsId: candidate.examCandidateDocsId }} />}
      previewLabel="WHAT WILL BE SENT"
      preview={body}
      footer={<Button look="primary" onClick={send} busy={sending}>Let back in</Button>}
    >
      <p className="muted">
        {candidate.className ?? ''} {candidate.sectionNo ?? ''} · roll {candidate.rollNo ?? '—'} · now <b>{candidate.status}</b>
        {candidate.debarmentReason ? ` (${candidate.debarmentReason})` : ''}
        {candidate.status !== 'DEBARRED' ? ' — not debarred, so expect 409 CANDIDATE_NOT_DEBARRED' : ''}.
      </p>
      <div className="field-grid">
        <Field label="Note" hint="Optional. Up to 500 characters.">
          <Input value={note} placeholder="Fee paid this morning." onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Field label="The candidate's version" required hint="Filled from the list. Change it to see 409 CONCURRENT_MODIFICATION.">
          <Input value={version} onChange={(e) => setVersion(e.target.value)} />
        </Field>
      </div>
      {result && !result.ok ? (
        <div className="resp">
          <div className="resp-head"><span className="resp-status" data-ok="false">{result.bodyJson?.code ?? result.status}</span></div>
          <pre className="resp-body">{result.bodyJson?.message ?? result.bodyText}</pre>
        </div>
      ) : null}
    </Modal>
  )
}

/**
 * Stopping one child from sitting — #45. Open on every row, debarred ones too, so 409
 * CANDIDATE_ALREADY_DEBARRED can be seen.
 */
function DebarCandidate({ year, candidate, onClose, onDebarred }) {
  const { call } = useApi()
  const [reason, setReason] = useState('FEES_DUE')
  const [note, setNote] = useState('')
  const [version, setVersion] = useState(String(candidate.version ?? ''))
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  // An empty box sends nothing rather than "".
  const body = {
    ...(reason ? { reason } : {}),
    ...(note ? { note } : {}),
    version: version === '' ? undefined : Number(version),
  }

  const send = async () => {
    setSending(true)
    const answer = await call('debar-exam-candidate', { label: 'Debar a candidate', pathParams: { year, examCandidateDocsId: candidate.examCandidateDocsId }, body })
    setSending(false)
    setResult(answer)
    if (answer.ok) onDebarred(answer.bodyJson)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Debar ${candidate.fullName ?? candidate.studentDocsId}`}
      description="They leave the register of every paper still to come. A paper they already sat keeps its entry."
      endpoint={<EndpointTag id="debar-exam-candidate" name="Debar" look="primary" pathParams={{ year, examCandidateDocsId: candidate.examCandidateDocsId }} />}
      previewLabel="WHAT WILL BE SENT"
      preview={body}
      footer={<Button look="primary" onClick={send} busy={sending}>Debar</Button>}
    >
      <p className="muted">
        {candidate.className ?? ''} {candidate.sectionNo ?? ''} · roll {candidate.rollNo ?? '—'} · now <b>{candidate.status}</b>
        {candidate.status === 'DEBARRED' ? ' — already debarred, so expect 409 CANDIDATE_ALREADY_DEBARRED' : ''}.
      </p>
      <div className="field-grid">
        <Field label="Reason" required hint="Empty is 400 VALIDATION_FAILED.">
          <Select value={reason} options={['', 'FEES_DUE', 'ATTENDANCE_SHORTAGE', 'DISCIPLINARY', 'DOCUMENTS_PENDING', 'OTHER']} onChange={setReason} />
        </Field>
        <Field label="Note" hint="Optional — but required with OTHER (400 NOTE_REQUIRED). Up to 500 characters.">
          <Input value={note} placeholder="Term 1 fee unpaid." onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Field label="The candidate's version" required hint="Filled from the list. Change it to see 409 CONCURRENT_MODIFICATION.">
          <Input value={version} onChange={(e) => setVersion(e.target.value)} />
        </Field>
      </div>
      {result && !result.ok ? (
        <div className="resp">
          <div className="resp-head"><span className="resp-status" data-ok="false">{result.bodyJson?.code ?? result.status}</span></div>
          <pre className="resp-body">{result.bodyJson?.message ?? result.bodyText}</pre>
        </div>
      ) : null}
    </Modal>
  )
}

/**
 * Adding the children who may sit — #43. One section at a time: the whole section, or the children
 * named. STAYS OPEN AFTER A SUCCESSFUL ADD and shows who was added and who already was, because the
 * office goes section by section.
 */
function AddCandidates({ year, exam, onClose }) {
  const { call } = useApi()
  const [classes, setClasses] = useState([])
  const [classDocsId, setClassDocsId] = useState('')
  const [sections, setSections] = useState([])
  const [sectionNo, setSectionNo] = useState('')
  //! THE SECTION'S CHILDREN, from their academic records — one row per child.
  const [roster, setRoster] = useState([])
  //! THE TICKED CHILDREN. None ticked sends the whole section.
  const [named, setNamed] = useState([])
  const [typed, setTyped] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  //! THE YEAR'S CLASSES, for the dropdown.
  useEffect(() => {
    let live = true
    call('list-school-classes', { label: `Classes in ${year}`, pathParams: { year }, query: { page: '0', size: '100' } })
      .then((answer) => { if (live) setClasses(answer.ok ? (answer.bodyJson?.content ?? []) : []) })
    return () => { live = false }
  }, [call, year])

  //! THE CHOSEN CLASS'S SECTIONS.
  useEffect(() => {
    if (!classDocsId) return undefined
    let live = true
    call('list-class-sections', { label: 'Sections of the class', pathParams: { year, id: classDocsId } })
      .then((answer) => { if (live) setSections(answer.ok ? (answer.bodyJson?.sections ?? []) : []) })
    return () => { live = false }
  }, [call, year, classDocsId])

  //! IN THE SECTION DURING THE EXAM — the same rule the server uses for a named child. Children who
  //! left before it or join after it are not listed; one can still be sent by id below.
  const duringExam = (one) => one.status !== 'CANCELLED'
    && one.effectiveFrom <= exam.endDate
    && (!one.effectiveUntil || one.effectiveUntil >= exam.startDate)

  //! THE CHOSEN SECTION'S CHILDREN, fetched as soon as both are picked. Picking a class or section
  //! clears the ticks.
  const rosterQuery = { classDocsId, sectionNo, page: '0', size: '100', sort: 'rollNo' }
  useEffect(() => {
    if (!classDocsId || !sectionNo) return undefined
    let live = true
    call('list-student-records', { label: 'Children in the section', pathParams: { year }, query: rosterQuery })
      .then((answer) => {
        if (!live) return
        //! A child can have more than one record in a section (a transfer and back); one row each.
        const seen = new Map()
        for (const one of (answer.ok ? (answer.bodyJson?.content ?? []) : [])) {
          if (duringExam(one) && !seen.has(one.studentDocsId)) seen.set(one.studentDocsId, one)
        }
        setRoster([...seen.values()])
      })
    return () => { live = false }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [call, year, classDocsId, sectionNo])

  const toggleChild = (id) => setNamed((old) => (old.includes(id) ? old.filter((x) => x !== id) : [...old, id]))
  const tickAll = () => setNamed(roster.map((one) => one.studentDocsId))
  const addTyped = () => {
    const id = typed.trim()
    if (id) setNamed((old) => (old.includes(id) ? old : [...old, id]))
    setTyped('')
  }
  const typedOnly = named.filter((id) => !roster.some((one) => one.studentDocsId === id))

  const body = {
    classDocsId,
    sectionNo,
    ...(named.length ? { studentDocsIds: named } : {}),
  }

  const send = async () => {
    setSending(true)
    const answer = await call('add-exam-candidates', { label: 'Add candidates', pathParams: { year, examDocsId: exam.examDocsId }, body })
    setSending(false)
    setResult(answer)
  }

  const done = result?.ok ? result.bodyJson : null
  const rowsOf = (list) => (
    <div className="table-scroll"><table className="data-table">
      <thead><tr><th>Name</th><th>Admission no.</th><th>Roll</th><th>Status</th><th>Candidate id</th></tr></thead>
      <tbody>
        {list.map((one) => (
          <tr key={one.examCandidateDocsId}>
            <td>{one.fullName ?? one.studentDocsId}</td>
            <td>{one.admissionNo ?? '—'}</td>
            <td>{one.rollNo ?? '—'}</td>
            <td><Badge>{one.status}</Badge>{one.debarmentReason ? ` ${one.debarmentReason}` : ''}</td>
            <td className="mono muted">{one.examCandidateDocsId}</td>
          </tr>
        ))}
      </tbody>
    </table></div>
  )

  return (
    <Modal
      open
      onClose={onClose}
      title={`Add candidates to ${exam.name}`}
      description="One section at a time. With nobody named, everyone in the section on the exam's first day. A child already on the list is skipped, never an error."
      endpoint={<EndpointTag id="add-exam-candidates" name="Add" look="primary" pathParams={{ year, examDocsId: exam.examDocsId }} />}
      previewLabel="WHAT WILL BE SENT"
      preview={body}
      footer={<Button look="primary" onClick={send} busy={sending}>Add</Button>}
    >
      <p className="muted">This exam is <b>{exam.status}</b>{exam.status === 'COMPLETED' || exam.status === 'CANCELLED' ? ' — nobody can be added, so expect 409 EXAM_NOT_EDITABLE' : ''}.</p>
      <div className="field-grid">
        <Field label="Class" required hint="A class of this year. Another id is 404 CLASS_NOT_FOUND.">
          <div className="picker-pair">
            <Select value={classes.some((one) => one.schoolClassId === classDocsId) ? classDocsId : ''}
              options={['', ...classes.map((one) => ({ value: one.schoolClassId, label: one.name }))]}
              onChange={(id) => { setClassDocsId(id); setSectionNo(''); setSections([]); setRoster([]); setNamed([]) }} />
            <Input value={classDocsId} placeholder="classDocsId" onChange={(e) => setClassDocsId(e.target.value)} />
          </div>
        </Field>
        <Field label="Section" required hint="Any case. One the class lacks is 400 SECTION_NOT_IN_CLASS; a switched-off one is 409 SECTION_NOT_ACTIVE.">
          <div className="picker-pair">
            <Select value={sections.some((one) => one.sectionNo === sectionNo) ? sectionNo : ''}
              options={['', ...sections.map((one) => ({ value: one.sectionNo, label: `${one.sectionNo}${one.active === false ? ' (off)' : ''}` }))]}
              onChange={(no) => { setSectionNo(no); setRoster([]); setNamed([]) }} />
            <Input value={sectionNo} placeholder="A" onChange={(e) => setSectionNo(e.target.value)} />
          </div>
        </Field>
        <Field label="Children" hint="Everyone in the chosen class and section during the exam, from their academic records. Tick the ones who may sit — or tick none to add the whole section as it stands on the exam's first day. A child sent by id who is not in the section then is 400 STUDENT_NOT_IN_SECTION.">
          <div className="stack">
            {!classDocsId || !sectionNo ? <p className="muted">Pick a class and a section to see its children.</p> : null}
            {classDocsId && sectionNo ? (
              <>
                <div className="picker-pair">
                  <Button onClick={tickAll}>Tick all</Button>
                  <Button onClick={() => setNamed([])}>Clear</Button>
                  <span className="muted">{named.length ? `${named.length} ticked — only these are sent` : 'None ticked — the whole section is sent'}</span>
                </div>
                {roster.length ? (
                  <div className="table-scroll"><table className="data-table">
                    <thead><tr><th /><th>Name</th><th>Admission no.</th><th>Roll</th><th>Placement</th></tr></thead>
                    <tbody>
                      {roster.map((one) => (
                        <tr key={one.studentDocsId}>
                          <td><input type="checkbox" checked={named.includes(one.studentDocsId)} onChange={() => toggleChild(one.studentDocsId)} /></td>
                          <td>{one.studentName ?? one.studentDocsId}</td>
                          <td>{one.admissionNo ?? '—'}</td>
                          <td>{one.rollNo ?? '—'}</td>
                          <td>
                            <Badge>{one.status}</Badge>{' '}
                            <span className="muted">from {one.effectiveFrom}{one.effectiveUntil ? ` to ${one.effectiveUntil}` : ''}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table></div>
                ) : <p className="muted">Nobody is in this section during the exam.</p>}
              </>
            ) : null}
            {/* ANY OTHER CHILD BY ID — so one from another section can be sent to see the refusal. */}
            {typedOnly.map((id) => (
              <div key={id} className="picker-pair" style={{ alignItems: 'center' }}>
                <span className="mono">{id}</span>
                <Button onClick={() => toggleChild(id)}>Remove</Button>
              </div>
            ))}
            <div className="picker-pair">
              <Input value={typed} placeholder="another studentDocsId" onChange={(e) => setTyped(e.target.value)} />
              <Button onClick={addTyped}>Add by id</Button>
            </div>
          </div>
        </Field>
      </div>
      <p className="muted">
        <EndpointTag id="list-school-classes" name="Classes" pathParams={{ year }} query={{ page: '0', size: '100' }} />{' '}
        <EndpointTag id="list-class-sections" name="Sections" pathParams={{ year, id: classDocsId }} />{' '}
        <EndpointTag id="list-student-records" name="Children" pathParams={{ year }} query={rosterQuery} />
      </p>
      {done ? (
        <div className="stack">
          <p><b>{done.addedCount}</b> added, <b>{done.alreadyCandidateCount}</b> already candidates — {done.className} {done.sectionNo}. <span className="muted">{done.nextStep}</span></p>
          {done.added.length ? <><h4>Added</h4>{rowsOf(done.added)}</> : null}
          {done.alreadyCandidates.length ? <><h4>Already candidates</h4>{rowsOf(done.alreadyCandidates)}</> : null}
        </div>
      ) : null}
      {result && !result.ok ? (
        <div className="resp">
          <div className="resp-head"><span className="resp-status" data-ok="false">{result.bodyJson?.code ?? result.status}</span></div>
          <pre className="resp-body">{result.bodyJson?.message ?? result.bodyText}</pre>
        </div>
      ) : null}
    </Modal>
  )
}

/**
 * Publishing the datesheet — #3. Open whatever the exam's status, so every refusal can be seen.
 */
function PublishExam({ year, exam, onClose, onPublished }) {
  const { call } = useApi()
  const [version, setVersion] = useState(String(exam.version ?? ''))
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  const body = { version: version === '' ? undefined : Number(version) }

  const send = async () => {
    setSending(true)
    const answer = await call('publish-exam', { label: 'Publish the datesheet', pathParams: { year, examDocsId: exam.examDocsId }, body })
    setSending(false)
    setResult(answer)
    if (answer.ok) onPublished(answer.bodyJson)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Publish ${exam.name}`}
      description="The exam and every draft paper become PUBLISHED. A paper added afterwards is published straight away."
      endpoint={<EndpointTag id="publish-exam" name="Publish" look="primary" pathParams={{ year, examDocsId: exam.examDocsId }} />}
      previewLabel="WHAT WILL BE SENT"
      preview={body}
      footer={<Button look="primary" onClick={send} busy={sending}>Publish</Button>}
    >
      <p className="muted">
        This exam is <b>{exam.status}</b>{exam.status === 'DRAFT' ? '' : ' — only a DRAFT is published, so expect a 409'}.
        It needs at least one paper, a room on every paper, and no section sitting two papers at once.
      </p>
      <div className="field-grid">
        <Field label="The exam's version" required hint="Filled from the exam. Change it to see 409 CONCURRENT_MODIFICATION.">
          <Input value={version} onChange={(e) => setVersion(e.target.value)} />
        </Field>
      </div>
      {result && !result.ok ? (
        <div className="resp">
          <div className="resp-head"><span className="resp-status" data-ok="false">{result.bodyJson?.code ?? result.status}</span></div>
          <pre className="resp-body">{result.bodyJson?.message ?? result.bodyText}</pre>
        </div>
      ) : null}
    </Modal>
  )
}

/**
 * Fixing one exam — #2. Every box starts at the stored value; only a box that was changed is sent.
 */
function EditExam({ year, exam, onClose, onSaved }) {
  const { call } = useApi()
  const [name, setName] = useState(exam.name)
  const [termDocsId, setTermDocsId] = useState(exam.termDocsId)
  const [startDate, setStartDate] = useState(exam.startDate)
  const [endDate, setEndDate] = useState(exam.endDate)
  const [weightPercent, setWeightPercent] = useState(exam.weightPercent != null ? String(exam.weightPercent) : '')
  const [gradingSchemeDocsId, setGradingSchemeDocsId] = useState(exam.gradingSchemeDocsId ?? '')
  const [version, setVersion] = useState(String(exam.version ?? ''))
  const [terms, setTerms] = useState([])
  const [schemes, setSchemes] = useState([])
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  //! THE YEAR'S TERMS AND THE SCHOOL'S SCHEMES, for the two dropdowns. Retired ones are listed too.
  useEffect(() => {
    let live = true
    call('list-academic-terms', { label: 'Terms to pick from', pathParams: { year }, query: { size: '100' } })
      .then((answer) => { if (live) setTerms(answer.ok ? (answer.bodyJson?.content ?? []) : []) })
    call('list-grading-schemes', { label: 'Grading schemes to pick from', query: { size: '100' } })
      .then((answer) => { if (live) setSchemes(answer.ok ? (answer.bodyJson?.content ?? []) : []) })
    return () => { live = false }
  }, [call, year])

  //! ONLY THE CHANGED BOXES. An emptied scheme box is sent as "" — that removes the scheme.
  const body = {}
  if (name !== exam.name) body.name = name
  if (termDocsId !== exam.termDocsId) body.termDocsId = termDocsId
  if (startDate !== exam.startDate) body.startDate = startDate
  if (endDate !== exam.endDate) body.endDate = endDate
  if (weightPercent !== (exam.weightPercent != null ? String(exam.weightPercent) : '') && weightPercent !== '') {
    body.weightPercent = Number(weightPercent)
  }
  if (gradingSchemeDocsId !== (exam.gradingSchemeDocsId ?? '')) body.gradingSchemeDocsId = gradingSchemeDocsId
  body.version = version === '' ? undefined : Number(version)

  const send = async () => {
    setSending(true)
    const answer = await call('update-exam', { label: 'Save the exam', pathParams: { year, examDocsId: exam.examDocsId }, body })
    setSending(false)
    setResult(answer)
    if (answer.ok) onSaved(answer.bodyJson)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Edit ${exam.name}`}
      description="Only the boxes you change are sent. The term can change only while the exam has no papers."
      endpoint={<EndpointTag id="update-exam" name="Save" look="primary" pathParams={{ year, examDocsId: exam.examDocsId }} />}
      previewLabel="WHAT WILL BE SENT"
      preview={body}
      footer={<Button look="primary" onClick={send} busy={sending}>Save</Button>}
    >
      <div className="field-grid">
        <Field label="Name" hint="Unique in the year, ignoring case. Emptied is 400 EXAM_NAME_REQUIRED.">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Term" hint="Only while the exam has no papers (409 EXAM_HAS_PAPERS). The dates must fit the new term.">
          <div className="picker-pair">
            <Select value={terms.some((one) => one.termDocsId === termDocsId) ? termDocsId : ''}
              options={['', ...terms.map((one) => ({
                value: one.termDocsId,
                label: `${one.name} · ${one.startDate} to ${one.endDate}${one.active === false ? ' · retired' : ''}`,
              }))]}
              onChange={setTermDocsId} />
            <Input value={termDocsId} onChange={(e) => setTermDocsId(e.target.value)} />
          </div>
        </Field>
        <Field label="Starts" hint="Inside the term, and still holding every paper (409 PAPERS_OUTSIDE_DATES).">
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </Field>
        <Field label="Ends">
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
        <Field label="Weight %" hint="Above 0 and at most 100. It cannot be cleared here — an empty box sends nothing.">
          <Input value={weightPercent} onChange={(e) => setWeightPercent(e.target.value)} />
        </Field>
        <Field label="Grading scheme" hint="Empty the box to remove the scheme. A newly chosen retired one is 409 GRADING_SCHEME_NOT_ACTIVE.">
          <div className="picker-pair">
            <Select value={schemes.some((one) => one.gradingSchemeDocsId === gradingSchemeDocsId) ? gradingSchemeDocsId : ''}
              options={['', ...schemes.map((one) => ({
                value: one.gradingSchemeDocsId,
                label: `${one.name} ${one.schemeVersion ?? ''}${one.active === false ? ' · retired' : ''}`,
              }))]}
              onChange={setGradingSchemeDocsId} />
            <Input value={gradingSchemeDocsId} onChange={(e) => setGradingSchemeDocsId(e.target.value)} />
          </div>
        </Field>
        <Field label="The exam's version" required hint="Filled from the exam. Change it to see 409 CONCURRENT_MODIFICATION.">
          <Input value={version} onChange={(e) => setVersion(e.target.value)} />
        </Field>
      </div>
      <p className="muted">
        <EndpointTag id="list-academic-terms" name="Terms" pathParams={{ year }} query={{ size: '100' }} />{' '}
        <EndpointTag id="list-grading-schemes" name="Schemes" query={{ size: '100' }} />
      </p>
      {result && !result.ok ? (
        <div className="resp">
          <div className="resp-head"><span className="resp-status" data-ok="false">{result.bodyJson?.code ?? result.status}</span></div>
          <pre className="resp-body">{result.bodyJson?.message ?? result.bodyText}</pre>
        </div>
      ) : null}
    </Modal>
  )
}

/**
 * Adding a paper — #8. One subject of one class, for the sections ticked, at one date and time.
 * One paper is saved per section. The boxes on one side, what will be sent on the other.
 */
function AddPaper({ year, exam, onClose, onAdded }) {
  const { call } = useApi()
  const [classes, setClasses] = useState([])
  const [classDocsId, setClassDocsId] = useState('')
  const [sections, setSections] = useState([])
  const [subjects, setSubjects] = useState([])
  const [ticked, setTicked] = useState([])
  //! EXTRA SECTIONS TYPED BY HAND, comma separated — so a section the class does not have can be
  //! sent to see 400 SECTION_NOT_IN_CLASS.
  const [extraSections, setExtraSections] = useState('')
  const [subjectCode, setSubjectCode] = useState('')
  const [componentName, setComponentName] = useState('')
  const [examDate, setExamDate] = useState(exam.startDate)
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('12:00')
  const [maximumMarks, setMaximumMarks] = useState('100')
  const [passingMarks, setPassingMarks] = useState('')
  //! THE PAPER'S ROOMS — each with its seats and its own invigilators. Several when the
  //! students do not fit in one.
  const [rooms, setRooms] = useState([])
  const [staff, setStaff] = useState([])
  const [schoolRooms, setSchoolRooms] = useState([])
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)

  //! THE YEAR'S CLASSES AND THE SCHOOL'S STAFF, for the dropdowns.
  useEffect(() => {
    let live = true
    call('list-school-classes', { label: `Classes in ${year}`, pathParams: { year }, query: { page: '0', size: '100' } })
      .then((answer) => { if (live) setClasses(answer.ok ? (answer.bodyJson?.content ?? []) : []) })
    call('list-staff', { label: 'Staff to pick invigilators from', query: { size: '100' } })
      .then((answer) => { if (live) setStaff(answer.ok ? (answer.bodyJson?.content ?? []) : []) })
    call('list-rooms', { label: 'Rooms to pick from', query: { size: '100' } })
      .then((answer) => { if (live) setSchoolRooms(answer.ok ? (answer.bodyJson?.content ?? []) : []) })
    return () => { live = false }
  }, [call, year])

  //! THE CHOSEN CLASS'S SECTIONS AND SUBJECTS. Picking a class clears the ticks and the subject.
  useEffect(() => {
    if (!classDocsId) return undefined
    let live = true
    call('list-class-sections', { label: 'Sections of the class', pathParams: { year, id: classDocsId } })
      .then((answer) => { if (live) setSections(answer.ok ? (answer.bodyJson?.sections ?? []) : []) })
    call('list-class-subjects', { label: 'Subjects of the class', pathParams: { year, id: classDocsId } })
      .then((answer) => { if (live) setSubjects(answer.ok ? (answer.bodyJson?.subjects ?? []) : []) })
    return () => { live = false }
  }, [call, year, classDocsId])

  const pickClass = (id) => { setClassDocsId(id); setTicked([]); setSubjectCode(''); setSections([]); setSubjects([]) }
  const toggle = (sectionNo) => setTicked((old) => (old.includes(sectionNo) ? old.filter((one) => one !== sectionNo) : [...old, sectionNo]))
  const addRoom = () => setRooms((old) => [...old, { roomDocsId: '', seatCount: '', invigilators: [], typed: '' }])
  const updateRoom = (index, change) => setRooms((old) => old.map((one, i) => (i === index ? { ...one, ...change } : one)))
  const removeRoom = (index) => setRooms((old) => old.filter((_, i) => i !== index))
  const addInvigilator = (index, id) => {
    if (!id) return
    setRooms((old) => old.map((one, i) => (i === index && !one.invigilators.includes(id)
      ? { ...one, invigilators: [...one.invigilators, id], typed: '' } : one)))
  }

  const typed = extraSections.split(',').map((one) => one.trim()).filter(Boolean)
  const subjectOptions = [...new Set(subjects.map((one) => one.subjectCode))]

  // An empty optional box sends nothing rather than "".
  const body = {
    classDocsId,
    sectionNos: [...ticked, ...typed],
    subjectCode,
    ...(componentName ? { componentName } : {}),
    examDate,
    startTime,
    endTime,
    maximumMarks: maximumMarks === '' ? undefined : Number(maximumMarks),
    ...(passingMarks !== '' ? { passingMarks: Number(passingMarks) } : {}),
    ...(rooms.length ? {
      rooms: rooms.map((one) => ({
        roomDocsId: one.roomDocsId,
        seatCount: one.seatCount === '' ? undefined : Number(one.seatCount),
        ...(one.invigilators.length ? { invigilatorDocsIds: one.invigilators } : {}),
      })),
    } : {}),
  }

  const send = async () => {
    setSending(true)
    const answer = await call('add-exam-paper', { label: 'Add a paper', pathParams: { year, examDocsId: exam.examDocsId }, body })
    setSending(false)
    setResult(answer)
    if (answer.ok) onAdded(answer.bodyJson)
  }

  const nameOf = (id) => staff.find((one) => one.staffDocsId === id)?.fullName ?? id

  return (
    <Modal
      open
      onClose={onClose}
      title={`Add a paper — ${exam.name}`}
      description={`One subject for the sections ticked, at one date and time — one paper per section. The date must be inside ${exam.startDate} to ${exam.endDate} and a working day.`}
      endpoint={<EndpointTag id="add-exam-paper" name="Add" look="primary" pathParams={{ year, examDocsId: exam.examDocsId }} />}
      previewLabel="WHAT WILL BE SENT"
      preview={body}
      footer={<Button look="primary" onClick={send} busy={sending}>Add</Button>}
    >
      <div className="field-grid">
        <Field label="Class" required hint="A class of this year. Another id is 404 CLASS_NOT_FOUND.">
          <div className="picker-pair">
            <Select value={classes.some((one) => one.schoolClassId === classDocsId) ? classDocsId : ''}
              options={['', ...classes.map((one) => ({ value: one.schoolClassId, label: one.name }))]}
              onChange={pickClass} />
            <Input value={classDocsId} placeholder="classDocsId" onChange={(e) => setClassDocsId(e.target.value)} />
          </div>
        </Field>
        <Field label="Sections" required hint="Tick one or more. Typed ones are added too — a section the class lacks is 400 SECTION_NOT_IN_CLASS; the same one twice is 400 DUPLICATE_SECTION_IN_REQUEST.">
          <div>
            {sections.map((one) => (
              <label key={one.sectionNo} style={{ marginRight: 12 }}>
                <input type="checkbox" checked={ticked.includes(one.sectionNo)} onChange={() => toggle(one.sectionNo)} />
                {' '}{one.sectionNo}{one.active === false ? ' (off)' : ''}
              </label>
            ))}
            <Input value={extraSections} placeholder="more, comma separated" onChange={(e) => setExtraSections(e.target.value)} />
          </div>
        </Field>
        <Field label="Subject" required hint="Picked from the class's subjects, or typed. One not taught in a ticked section is 400 SUBJECT_NOT_TAUGHT_IN_SECTION, naming it.">
          <div className="picker-pair">
            <Select value={subjectOptions.includes(subjectCode) ? subjectCode : ''} options={['', ...subjectOptions]} onChange={setSubjectCode} />
            <Input value={subjectCode} placeholder="MATHEMATICS" onChange={(e) => setSubjectCode(e.target.value)} />
          </div>
        </Field>
        <Field label="Part" hint="Theory, Practical, Oral… Empty when the subject has one paper. The same subject and part twice for a section, ignoring case, is 409 PAPER_ALREADY_SCHEDULED.">
          <Input value={componentName} placeholder="Theory" onChange={(e) => setComponentName(e.target.value)} />
        </Field>
        <Field label="Date" required hint="Outside the exam is 409 PAPER_OUTSIDE_EXAM; a holiday is 404 NOT_A_WORKING_DAY.">
          <Input type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
        </Field>
        <Field label="Time" required hint="The start must be before the end (400 INVALID_TIME_RANGE).">
          <div className="picker-pair">
            <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </div>
        </Field>
        <Field label="Marks" required hint="Maximum above 0; passing optional and not above the maximum (400 PASSING_MARKS_ABOVE_MAXIMUM).">
          <div className="picker-pair">
            <Input value={maximumMarks} placeholder="maximum" onChange={(e) => setMaximumMarks(e.target.value)} />
            <Input value={passingMarks} placeholder="passing" onChange={(e) => setPassingMarks(e.target.value)} />
          </div>
        </Field>
        <Field label="Rooms" hint="Optional while drafting. One room, or several when the students do not fit — each with how many sit there — all the ticked sections together, not one section — and who is on duty in it. A room is picked from the school's rooms, or its id typed. Unknown is 404 ROOM_NOT_FOUND; too many for it is 409 ROOM_OVER_CAPACITY; one holding another sitting is 409 ROOM_CLASH; the same room twice is 400 DUPLICATE_ROOM_IN_REQUEST.">
          <div className="stack">
            {rooms.map((one, index) => (
              <div key={index} className="card" style={{ padding: 8 }}>
                <div className="picker-pair">
                  <Select value={schoolRooms.some((room) => room.roomDocsId === one.roomDocsId) ? one.roomDocsId : ''}
                    options={['', ...schoolRooms.map((room) => ({
                      value: room.roomDocsId,
                      label: `${room.name}${room.capacity ? ` · ${room.capacity} seats` : ''}${room.status !== 'IN_USE' ? ` · ${room.status}` : ''}`,
                    }))]}
                    onChange={(id) => updateRoom(index, { roomDocsId: id })} />
                  <Input value={one.roomDocsId} placeholder="roomDocsId" onChange={(e) => updateRoom(index, { roomDocsId: e.target.value })} />
                  <Input value={one.seatCount} placeholder="seats, all sections (optional)" onChange={(e) => updateRoom(index, { seatCount: e.target.value })} />
                  <Button onClick={() => removeRoom(index)}>Remove room</Button>
                </div>
                {/* THE PEOPLE ALREADY ON DUTY IN THIS ROOM, then the picker for the next one below them. */}
                {/* One row per person: the name and the staff id, shown as text — to change one, remove
                    them and add again — and a Remove button. */}
                {one.invigilators.map((id) => (
                  <div key={id} className="picker-pair" style={{ alignItems: 'center' }}>
                    <b>{nameOf(id)}</b>
                    <span className="mono muted">{id}</span>
                    <Button onClick={() => updateRoom(index, { invigilators: one.invigilators.filter((x) => x !== id) })}>Remove</Button>
                  </div>
                ))}
                {/* PICKING A PERSON ONLY FILLS THE ID BOX. Nothing is added until "Add invigilator" is
                    clicked, and the id can be edited first — so an unknown id can still be sent. */}
                <div className="picker-pair">
                  <Select value={staff.some((person) => person.staffDocsId === one.typed) ? one.typed : ''}
                    options={['', ...staff.map((person) => ({ value: person.staffDocsId, label: person.fullName }))]}
                    onChange={(id) => updateRoom(index, { typed: id })} />
                  <Input value={one.typed} placeholder="staffDocsId" onChange={(e) => updateRoom(index, { typed: e.target.value })} />
                </div>
                <div>
                  <Button onClick={() => addInvigilator(index, one.typed.trim())}>Add invigilator</Button>
                </div>
              </div>
            ))}
            <Button onClick={addRoom}>Add a room</Button>
            <p className="muted">A person on duty in two rooms is 400 INVIGILATOR_IN_TWO_ROOMS; one already on duty at another sitting then is 409 INVIGILATOR_CLASH.</p>
          </div>
        </Field>
      </div>
      <p className="muted">
        <EndpointTag id="list-school-classes" name="Classes" pathParams={{ year }} query={{ page: '0', size: '100' }} />{' '}
        <EndpointTag id="list-class-sections" name="Sections" pathParams={{ year, id: classDocsId }} />{' '}
        <EndpointTag id="list-class-subjects" name="Subjects" pathParams={{ year, id: classDocsId }} />{' '}
        <EndpointTag id="list-staff" name="Staff" query={{ size: '100' }} />{' '}
        <EndpointTag id="list-rooms" name="Rooms" query={{ size: '100' }} />
      </p>
      {result && !result.ok ? (
        <div className="resp">
          <div className="resp-head"><span className="resp-status" data-ok="false">{result.bodyJson?.code ?? result.status}</span></div>
          <pre className="resp-body">{result.bodyJson?.message ?? result.bodyText}</pre>
        </div>
      ) : null}
    </Modal>
  )
}
