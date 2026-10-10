import { useEffect, useState } from 'react'
import apiCall from '../../utils/apiCall'
import assetUrl from '../../utils/assetUrl'
import { formatDate, formatPhone, formatShortDate, formatTime, sulaimaniDate } from '../../utils/format'
import { DAY_NAMES, END_OPTIONS, START_OPTIONS, minutesOf, rangesOverlap } from '../../utils/time'
import Button from '../../components/ui/Button'
import ErrorMessage from '../../components/ui/ErrorMessage'
import Icon from '../../components/ui/Icon'
import Select from '../../components/ui/Select'
import Spinner from '../../components/ui/Spinner'
import StatusBadge from '../../components/ui/StatusBadge'
import TextArea from '../../components/ui/TextArea'
import './AdminVisitsPage.css'

const MODE_NAMES = { in_person: 'In person', video: 'Video call' }
const MODE_OPTIONS = [
  { value: 'in_person', label: 'In person' },
  { value: 'video', label: 'Video call' },
]

const CHECKS = [
  { name: 'spaceExists', label: 'The space exists' },
  { name: 'matchesPhotos', label: 'It matches the photos' },
  { name: 'capacityRealistic', label: 'Capacity is realistic' },
]
const noChecks = { spaceExists: false, matchesPhotos: false, capacityRealistic: false }

// Office hours in a fixed order (day, then start), so "changed?" can be checked by comparing text.
function sortHours(hours) {
  return [...hours].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
}

// The visits grouped by Sulaimani day: [{ day: '2026-10-07', visits: [...] }]
function groupByDay(visits) {
  const days = []
  for (const visit of visits) {
    const day = sulaimaniDate(visit.startsAt)
    if (days.length === 0 || days[days.length - 1].day !== day) days.push({ day, visits: [] })
    days[days.length - 1].visits.push(visit)
  }
  return days
}

// FR-04: the admin's weekly office hours for visits (each range is in person or video call,
// cut into 30-minute visits that owners can book up to 1 week ahead), the booked visits,
// and each visit's result with the 3-item checklist. Approving publishes the space
// (and makes a first-time host an owner).
export default function AdminVisitsPage() {
  // Booked visits
  const [visits, setVisits] = useState([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState('')

  // The opened visit
  const [visitId, setVisitId] = useState(null)
  const [visit, setVisit] = useState(null)
  const [detailError, setDetailError] = useState('')
  const [meetingLink, setMeetingLink] = useState('')
  const [linkError, setLinkError] = useState('')
  const [linkMessage, setLinkMessage] = useState('')
  const [checks, setChecks] = useState(noChecks)
  const [notes, setNotes] = useState('')
  const [notesError, setNotesError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState('') // '' | 'link' | 'approved' | 'rejected'
  const [doneMessage, setDoneMessage] = useState('')

  // Office hours
  const [hours, setHours] = useState(null)
  const [savedHours, setSavedHours] = useState(null)
  const [adding, setAdding] = useState(null) // { day, startTime, endTime, mode, error } while a day's add row is open
  const [hoursError, setHoursError] = useState('')
  const [hoursMessage, setHoursMessage] = useState('')
  const [hoursBusy, setHoursBusy] = useState(false)

  // Load the booked visits (and open the first) and the office hours.
  useEffect(() => {
    apiCall('get', '/admin/visits')
      .then((data) => {
        setVisits(data.items)
        if (data.items.length > 0) setVisitId(data.items[0].id)
      })
      .catch((err) => setListError(err.message))
      .finally(() => setListLoading(false))

    apiCall('get', '/admin/visit-hours')
      .then((data) => {
        setHours(sortHours(data.hours))
        setSavedHours(sortHours(data.hours))
      })
      .catch((err) => setHoursError(err.message))
  }, [])

  useEffect(() => {
    if (!visitId) return
    apiCall('get', `/admin/visits/${visitId}`)
      .then((data) => {
        setVisit(data.visit)
        setMeetingLink(data.visit.meetingLink || '')
      })
      .catch((err) => setDetailError(err.message))
  }, [visitId])

  function openVisit(id) {
    setVisitId(id)
    setVisit(null)
    setDetailError('')
    setLinkError('')
    setLinkMessage('')
    setChecks(noChecks)
    setNotes('')
    setNotesError('')
    setActionError('')
  }

  // ---------- The opened visit ----------
  async function saveLink() {
    setLinkError('')
    setLinkMessage('')
    if (!meetingLink.trim()) {
      setLinkError('Paste the meeting link first.')
      return
    }
    setBusy('link')
    try {
      const data = await apiCall('patch', `/admin/visits/${visitId}`, { meetingLink: meetingLink.trim() })
      setVisit(data.visit)
      setLinkMessage('Link saved. The owner sees it on their visit page.')
    } catch (err) {
      setLinkError(err.fields.meetingLink || err.message)
    }
    setBusy('')
  }

  async function complete(result) {
    if (result === 'rejected' && !notes.trim()) {
      setNotesError('Write what the owner should fix.')
      return
    }
    setNotesError('')
    setActionError('')
    setBusy(result)
    try {
      await apiCall('post', `/admin/visits/${visitId}/complete`, { ...checks, result, notes: notes.trim() })
      setVisits(visits.filter((v) => v.id !== visitId))
      setDoneMessage(
        result === 'approved'
          ? `"${visit.space.title}" is now live.`
          : `"${visit.space.title}" was rejected. The owner sees your notes and can resubmit.`,
      )
      openVisit(null)
    } catch (err) {
      setActionError(err.message)
      if (err.fields.notes) setNotesError(err.fields.notes)
    }
    setBusy('')
  }

  // ---------- Office hours ----------
  function changeHours(newHours) {
    setHours(sortHours(newHours))
    setHoursMessage('')
    setHoursError('')
  }

  function addRange() {
    const { day, startTime, endTime, mode } = adding
    if (minutesOf(endTime) <= minutesOf(startTime)) {
      setAdding({ ...adding, error: 'The end must be after the start.' })
      return
    }
    if (hours.some((r) => r.dayOfWeek === day && rangesOverlap(r, { startTime, endTime }))) {
      setAdding({ ...adding, error: 'These hours overlap hours you already added for this day.' })
      return
    }
    changeHours([...hours, { dayOfWeek: day, startTime, endTime, mode }])
    setAdding(null)
  }

  async function saveHours() {
    setHoursError('')
    setHoursMessage('')
    setHoursBusy(true)
    try {
      const data = await apiCall('put', '/admin/visit-hours', { hours })
      setHours(sortHours(data.hours))
      setSavedHours(sortHours(data.hours))
      setHoursMessage('Office hours saved. Owners see the new times right away.')
    } catch (err) {
      setHoursError(err.message) // e.g. 409: the change would remove a booked visit
    }
    setHoursBusy(false)
  }

  const allChecked = checks.spaceExists && checks.matchesPhotos && checks.capacityRealistic
  const hoursChanged = JSON.stringify(hours) !== JSON.stringify(savedHours)
  const now = new Date().toISOString()

  return (
    <div className="page">
      <h1 className="page-title">Verification visits</h1>
      {doneMessage && <p className="success-message" role="status">{doneMessage}</p>}

      <div className="admin-split">
        {/* Booked visits still waiting for a result, also past ones */}
        <section className="card section visits-list">
          <h2 className="section-title">Booked visits</h2>
          <ErrorMessage message={listError} />
          {listLoading && <Spinner />}
          {!listLoading && !listError && visits.length === 0 && (
            <p className="hint" style={{ fontSize: 15 }}>No visits are booked right now.</p>
          )}
          {groupByDay(visits).map(({ day, visits: dayVisits }) => (
            <div key={day} className="visits-day">
              <p className="visits-day-name">{formatShortDate(dayVisits[0].startsAt).toUpperCase()}</p>
              {dayVisits.map((v) => (
                <div key={v.id} className={v.id === visitId ? 'visits-row active' : 'visits-row'}>
                  <span className="visits-time">{formatTime(v.startsAt)}</span>
                  <button
                    type="button"
                    className="visits-open"
                    aria-current={v.id === visitId ? 'true' : undefined}
                    onClick={() => openVisit(v.id)}
                  >
                    {v.spaceTitle}
                  </button>
                  {v.startsAt <= now ? (
                    <StatusBadge status="awaiting_visit" label="Result needed" />
                  ) : (
                    <StatusBadge status="booked" label={MODE_NAMES[v.mode]} />
                  )}
                </div>
              ))}
            </div>
          ))}
        </section>

        {/* The opened visit */}
        <section className="card admin-detail">
          {!visitId && <p className="hint" style={{ fontSize: 15 }}>Open a booked visit on the left to record its result.</p>}
          <ErrorMessage message={detailError} />
          {visitId && !visit && !detailError && <Spinner />}
          {visit && (
            <>
              <div className="admin-detail-head">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <h2>{visit.space.title}</h2>
                  <p className="hint">
                    Owner: {visit.owner.fullName} · {formatPhone(visit.owner.phone)} · {formatDate(visit.startsAt)},{' '}
                    {formatTime(visit.startsAt)}
                  </p>
                </div>
                <StatusBadge status="booked" label={MODE_NAMES[visit.mode]} />
              </div>

              <p className="visits-detail-line">
                {visit.space.categoryName} · up to {visit.space.capacity} people
                {visit.mode === 'in_person' && (
                  <> · {[visit.space.addressText, visit.space.landmark].filter(Boolean).join(', ')}</>
                )}
              </p>

              {visit.space.photos.length > 0 && (
                <div className="visits-photos" aria-label="The owner's photos">
                  {visit.space.photos.map((photo, index) => (
                    <a key={photo.id} href={assetUrl(photo.url)} target="_blank" rel="noreferrer">
                      <img src={assetUrl(photo.url)} alt={`Photo ${index + 1} of ${visit.space.title}`} />
                    </a>
                  ))}
                </div>
              )}

              {visit.mode === 'video' && (
                <div className="field">
                  <label className="label" htmlFor="meetingLink">Meeting link (sent to the owner)</label>
                  <div className="visits-link-row">
                    <input
                      id="meetingLink"
                      className={linkError ? 'input input-error' : 'input'}
                      placeholder="https://meet.google.com/…"
                      value={meetingLink}
                      onChange={(e) => {
                        setMeetingLink(e.target.value)
                        setLinkMessage('')
                      }}
                    />
                    <Button variant="secondary" onClick={saveLink} loading={busy === 'link'} disabled={busy !== ''}>
                      Save link
                    </Button>
                  </div>
                  {linkError && <span className="field-error">{linkError}</span>}
                  {linkMessage && <span className="success-message" role="status">{linkMessage}</span>}
                </div>
              )}

              <fieldset className="visits-checklist">
                <legend className="label">Checklist</legend>
                <div className="visits-checks">
                  {CHECKS.map((check) => (
                    <label key={check.name} className={checks[check.name] ? 'visits-check active' : 'visits-check'}>
                      <input
                        type="checkbox"
                        checked={checks[check.name]}
                        onChange={(e) => setChecks({ ...checks, [check.name]: e.target.checked })}
                      />
                      {check.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <TextArea
                label="Notes (the owner sees these if rejected)"
                name="notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                error={notesError}
              />

              <div className="visits-decision">
                <Button onClick={() => complete('approved')} loading={busy === 'approved'} disabled={!allChecked || busy !== ''}>
                  Approve and publish
                </Button>
                <Button variant="danger" onClick={() => complete('rejected')} loading={busy === 'rejected'} disabled={busy !== ''}>
                  Reject
                </Button>
                <span className="hint">
                  Approve needs every item ticked. Approving an owner's first space also makes them a Space Owner.
                </span>
              </div>
              <ErrorMessage message={actionError} />
            </>
          )}
        </section>
      </div>

      {/* Weekly office hours */}
      <section className="card section">
        <div className="visits-hours-head">
          <div>
            <h2 className="section-title">Office hours</h2>
            <p className="hint">
              The times you are available for visits every week, in Sulaimani time. Each range is in person or by video
              call and is cut into 30-minute visits. Owners can book them up to 1 week ahead. Times that have a booked
              visit can't be removed until the visit has passed.
            </p>
          </div>
          <Button onClick={saveHours} loading={hoursBusy} disabled={!hours || !hoursChanged}>Save office hours</Button>
        </div>
        {hoursMessage && <p className="success-message" role="status">{hoursMessage}</p>}
        <ErrorMessage message={hoursError} />
        {!hours && !hoursError && <Spinner />}

        {hours && (
          <div>
            {DAY_NAMES.map((dayName, day) => {
              const dayHours = hours.filter((r) => r.dayOfWeek === day)
              return (
                <div key={dayName} className="visits-hours-day">
                  <span className="visits-hours-name">{dayName}</span>
                  <div className="visits-hours-ranges">
                    <div className="visits-hours-chips">
                      {dayHours.length === 0 && <span className="hint">No visits</span>}
                      {dayHours.map((range) => (
                        <span key={range.startTime} className="feature-chip">
                          <Icon name={range.mode === 'video' ? 'video' : 'pin'} size={16} />
                          {range.startTime} – {range.endTime} · {MODE_NAMES[range.mode]}
                          <button
                            type="button"
                            aria-label={`Remove ${dayName} ${range.startTime} to ${range.endTime}`}
                            onClick={() => changeHours(hours.filter((r) => r !== range))}
                          >
                            <Icon name="close" size={14} strokeWidth={2.5} />
                          </button>
                        </span>
                      ))}
                      {(!adding || adding.day !== day) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Add hours on ${dayName}`}
                          onClick={() => setAdding({ day, startTime: '10:00', endTime: '12:00', mode: 'in_person', error: '' })}
                        >
                          + Add hours
                        </Button>
                      )}
                    </div>

                    {adding && adding.day === day && (
                      <div className="visits-hours-add">
                        <Select
                          label="From"
                          id={`visit-from-${day}`}
                          name="startTime"
                          options={START_OPTIONS}
                          value={adding.startTime}
                          onChange={(e) => setAdding({ ...adding, startTime: e.target.value, error: '' })}
                        />
                        <Select
                          label="To"
                          id={`visit-to-${day}`}
                          name="endTime"
                          options={END_OPTIONS}
                          value={adding.endTime}
                          onChange={(e) => setAdding({ ...adding, endTime: e.target.value, error: '' })}
                        />
                        <Select
                          label="Visit type"
                          id={`visit-mode-${day}`}
                          name="mode"
                          options={MODE_OPTIONS}
                          value={adding.mode}
                          onChange={(e) => setAdding({ ...adding, mode: e.target.value, error: '' })}
                        />
                        <div className="visits-hours-buttons">
                          <Button size="sm" onClick={addRange}>Add</Button>
                          <Button variant="ghost" size="sm" onClick={() => setAdding(null)}>Cancel</Button>
                        </div>
                        {adding.error && <span className="field-error visits-hours-error">{adding.error}</span>}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
