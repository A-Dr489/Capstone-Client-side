import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import assetUrl from '../../utils/assetUrl'
import { formatDate, formatShortDate, formatTime, formatTimeRange, sulaimaniDate } from '../../utils/format'
import Button from '../../components/ui/Button'
import ErrorMessage from '../../components/ui/ErrorMessage'
import Icon from '../../components/ui/Icon'
import Spinner from '../../components/ui/Spinner'
import StatusBadge from '../../components/ui/StatusBadge'
import './BookVisitPage.css'

// The admin decides each time's visit type (office hours); the owner only sees it.
const MODES = [
  {
    value: 'in_person',
    label: 'In person',
    hint: 'A team member comes to the space. You or someone you trust must be there to open it.',
  },
  {
    value: 'video',
    label: 'Video call',
    hint: "You walk us around the space on your phone. We'll send you the meeting link.",
  },
]
const MODE_NAMES = { in_person: 'In person', video: 'Video call' }

const CHECKS = ['The space exists', 'It matches your photos', 'The capacity you stated is realistic']

// What to say when the space doesn't need a visit right now.
const NO_VISIT_TEXT = {
  draft: 'Submit this space first. Then you can book its visit here.',
  published: 'This space is already live, so it needs no visit.',
  paused: 'This space is already live, so it needs no visit.',
  rejected: 'This space was rejected. Fix it and submit it again, then book a new visit.',
}

// The free slots grouped by Sulaimani day: [{ day: '2026-10-07', slots: [...] }]
function groupByDay(slots) {
  const days = []
  for (const slot of slots) {
    const day = sulaimaniDate(slot.startsAt)
    if (days.length === 0 || days[days.length - 1].day !== day) days.push({ day, slots: [] })
    days[days.length - 1].slots.push(slot)
  }
  return days
}

// FR-04: the owner picks a free time from the admin's office hours (each time is either in person
// or a video call), or sees / cancels the booked visit.
export default function BookVisitPage() {
  const { id } = useParams()
  const [space, setSpace] = useState(null)
  const [categoryName, setCategoryName] = useState('')
  const [visit, setVisit] = useState(null) // the booked visit, or null
  const [slots, setSlots] = useState([])
  const [loadError, setLoadError] = useState('')

  const [chosenStart, setChosenStart] = useState(null) // startsAt of the chosen time
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([
      apiCall('get', `/spaces/${id}/manage`),
      apiCall('get', `/spaces/${id}/visit`),
      apiCall('get', '/visit-slots/available'),
      apiCall('get', '/categories'),
    ])
      .then(([spaceData, visitData, slotData, categoryData]) => {
        setSpace(spaceData.space)
        setVisit(visitData.visit)
        setSlots(slotData.items)
        const category = categoryData.items.find((c) => c.id === spaceData.space.categoryId)
        setCategoryName(category ? category.name : '')
      })
      .catch((err) => setLoadError(err.message))
  }, [id])

  if (loadError) {
    return (
      <div className="page page-narrow">
        <Link to="/host" className="back-link">← Your spaces</Link>
        <ErrorMessage message={loadError} />
      </div>
    )
  }
  if (!space) return <Spinner />

  // The free times may have changed (someone booked one, or we cancelled), so fetch them again.
  async function reloadSlots() {
    try {
      const data = await apiCall('get', '/visit-slots/available')
      setSlots(data.items)
    } catch {
      // keep the old list; the error above already explains what happened
    }
    setChosenStart(null)
  }

  async function bookVisit() {
    setError('')
    setBusy(true)
    try {
      const data = await apiCall('post', `/spaces/${id}/visit`, { startsAt: chosenStart })
      setVisit(data.visit)
      setSpace({ ...space, status: 'visit_scheduled' })
    } catch (err) {
      setError(err.fields.startsAt || err.message) // e.g. the time stopped being offered while the page was open
      if (err.status === 409 || err.status === 404 || err.status === 400) await reloadSlots()
    }
    setBusy(false)
  }

  async function cancelVisit() {
    if (!window.confirm('Cancel this visit? The time becomes free for others, and you can pick a new one.')) return
    setError('')
    setBusy(true)
    try {
      const data = await apiCall('delete', `/spaces/${id}/visit`)
      setSpace(data.space)
      setVisit(null)
      await reloadSlots()
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  const chosenSlot = slots.find((s) => s.startsAt === chosenStart)
  const cover = [...space.photos].sort((a, b) => a.position - b.position)[0]
  const started = visit && visit.startsAt <= new Date().toISOString()

  return (
    <div className="page">
      <div className="visit-header">
        <Link to="/host" className="back-link">← Your spaces</Link>
        <h1 className="page-title">{visit ? 'Your verification visit' : 'Book your verification visit'}</h1>
        <p className="hint" style={{ fontSize: 15 }}>
          A RoomBnB team member checks the space before it goes live. Visits take about 30 minutes.
        </p>
      </div>

      <div className="visit-layout">
        <div className="visit-main">
          <ErrorMessage message={error} />

          {/* A visit is booked: show it, with the meeting link or the address */}
          {visit && (
            <section className="card section">
              <h2 className="section-title">Your visit is booked</h2>
              <div className="visit-booked">
                <Icon name="clock" size={22} color="var(--navy)" />
                <div>
                  <strong>{formatDate(visit.startsAt)}, {formatTimeRange(visit.startsAt, visit.endsAt)}</strong>
                  <p className="hint">{MODE_NAMES[visit.mode]}</p>
                </div>
              </div>

              {visit.mode === 'video' &&
                (visit.meetingLink ? (
                  <p className="visit-detail">
                    Meeting link: <a href={visit.meetingLink} target="_blank" rel="noreferrer">{visit.meetingLink}</a>
                  </p>
                ) : (
                  <p className="visit-detail">We'll add the meeting link here before the call.</p>
                ))}
              {visit.mode === 'in_person' && (
                <p className="visit-detail">
                  We'll come to {space.addressText || space.landmark}. Make sure someone is there to open the space.
                </p>
              )}

              {started ? (
                <div className="info-box">
                  <Icon name="info" size={20} color="var(--navy)" />
                  <p>The visit time has passed. Your space goes live as soon as the result is recorded, or we tell you what to fix.</p>
                </div>
              ) : (
                <div className="visit-actions">
                  <Button variant="danger" onClick={cancelVisit} loading={busy}>Cancel visit</Button>
                  <span className="hint">You can pick another time after cancelling.</span>
                </div>
              )}
            </section>
          )}

          {/* No visit yet: choose how and when */}
          {!visit && space.status === 'awaiting_visit' && (
            <>
              <section className="card section">
                <h2 className="section-title">Choose a time</h2>
                <div className="visit-modes">
                  {MODES.map((m) => (
                    <div key={m.value} className="visit-mode">
                      <Icon name={m.value === 'video' ? 'video' : 'pin'} size={20} color="var(--navy)" />
                      <span className="visit-mode-text">
                        <strong>{m.label}</strong>
                        <span className="hint">{m.hint}</span>
                      </span>
                    </div>
                  ))}
                </div>

                {slots.length === 0 ? (
                  <p className="hint" style={{ fontSize: 15 }}>
                    No visit times are free in the next week. Check back in a few days.
                  </p>
                ) : (
                  <>
                    <div>
                      {groupByDay(slots).map(({ day, slots: daySlots }) => (
                        <div key={day} className="visit-day">
                          <span className="visit-day-name">{formatShortDate(daySlots[0].startsAt)}</span>
                          <div className="visit-slots">
                            {daySlots.map((slot) => (
                              <button
                                key={slot.startsAt}
                                type="button"
                                className={slot.startsAt === chosenStart ? 'visit-slot active' : 'visit-slot'}
                                aria-pressed={slot.startsAt === chosenStart}
                                aria-label={`${formatShortDate(slot.startsAt)}, ${formatTime(slot.startsAt)}, ${MODE_NAMES[slot.mode]}`}
                                onClick={() => setChosenStart(slot.startsAt)}
                              >
                                {formatTime(slot.startsAt)}
                                <span className="visit-slot-mode">{slot.mode === 'video' ? 'Video' : 'In person'}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="hint">Times are shown for the next 7 days. All times are Sulaimani time.</p>
                  </>
                )}
              </section>

              <div className="visit-actions">
                <Button onClick={bookVisit} loading={busy} disabled={!chosenSlot}>
                  {chosenSlot
                    ? `Confirm visit: ${formatShortDate(chosenSlot.startsAt)}, ${formatTime(chosenSlot.startsAt)} · ${MODE_NAMES[chosenSlot.mode]}`
                    : 'Choose a time first'}
                </Button>
                <span className="hint">You can cancel and pick another time later.</span>
              </div>
            </>
          )}

          {/* Any other status: nothing to book */}
          {!visit && space.status !== 'awaiting_visit' && (
            <section className="card section" style={{ alignItems: 'flex-start' }}>
              <p style={{ fontSize: 15 }}>{NO_VISIT_TEXT[space.status] || 'This space needs no visit right now.'}</p>
              <Link to={`/host/spaces/${space.id}/edit`} className="btn btn-secondary btn-sm">Open the listing</Link>
            </section>
          )}
        </div>

        <aside className="visit-aside">
          <section className="card visit-space">
            <div className="visit-space-photo">
              {cover ? <img src={assetUrl(cover.url)} alt="" /> : <Icon name="image" size={34} />}
            </div>
            <div className="visit-space-body">
              <StatusBadge status={space.status} />
              <p className="visit-space-title">{space.title}</p>
              <p className="hint">
                {[categoryName, space.capacity && `up to ${space.capacity} people`, space.city].filter(Boolean).join(' · ')}
              </p>
            </div>
          </section>

          <section className="card section visit-checks">
            <h2 className="section-title" style={{ fontSize: 17 }}>What we check</h2>
            {CHECKS.map((check) => (
              <div key={check} className="visit-check">
                <Icon name="check" size={18} color="#1b6139" strokeWidth={2.5} />
                {check}
              </div>
            ))}
          </section>
        </aside>
      </div>
    </div>
  )
}
