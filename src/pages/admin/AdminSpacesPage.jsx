import { useEffect, useState } from 'react'
import apiCall from '../../utils/apiCall'
import assetUrl from '../../utils/assetUrl'
import { formatDate, formatPhone, formatPrice, formatShortDate, formatTime } from '../../utils/format'
import Button from '../../components/ui/Button'
import ErrorMessage from '../../components/ui/ErrorMessage'
import MapPicker from '../../components/ui/MapPicker'
import Spinner from '../../components/ui/Spinner'
import StatusBadge from '../../components/ui/StatusBadge'
import TextArea from '../../components/ui/TextArea'
import './AdminSpacesPage.css'

const MODE_NAMES = { in_person: 'In person', video: 'Video call' }

// The badge in the list: "Awaiting visit", or the visit's date once one is booked.
function QueueBadge({ space }) {
  if (space.visit) return <StatusBadge status="visit_scheduled" label={`Visit ${formatShortDate(space.visit.startsAt)}`} />
  return <StatusBadge status={space.status} />
}

// FR-04: submitted spaces waiting for (or booked in for) a verification visit.
// The admin looks at the photos, details and pin, and can reject a clearly unsuitable space early.
export default function AdminSpacesPage() {
  const [items, setItems] = useState([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState('')

  const [selectedId, setSelectedId] = useState(null)
  const [selected, setSelected] = useState(null) // the opened space, in full
  const [detailError, setDetailError] = useState('')

  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [doneMessage, setDoneMessage] = useState('')

  useEffect(() => {
    apiCall('get', '/admin/spaces', null, { limit: 100 })
      .then((data) => {
        setItems(data.items)
        setSelectedId(data.items.length > 0 ? data.items[0].id : null)
      })
      .catch((err) => setListError(err.message))
      .finally(() => setListLoading(false))
  }, [])

  useEffect(() => {
    if (!selectedId) return
    apiCall('get', `/admin/spaces/${selectedId}`)
      .then((data) => setSelected(data.space))
      .catch((err) => setDetailError(err.message))
  }, [selectedId])

  function openSpace(id) {
    setSelectedId(id)
    setSelected(null)
    setDetailError('')
    setReason('')
    setReasonError('')
    setActionError('')
  }

  async function reject() {
    if (!reason.trim()) {
      setReasonError('Write a reason, so the owner knows what to fix.')
      return
    }
    setReasonError('')
    setActionError('')
    setBusy(true)
    try {
      await apiCall('post', `/admin/spaces/${selectedId}/reject`, { reason: reason.trim() })
      const remaining = items.filter((item) => item.id !== selectedId)
      setItems(remaining)
      setDoneMessage(`"${selected.title}" was rejected. The owner can fix it and submit it again.`)
      openSpace(remaining.length > 0 ? remaining[0].id : null)
    } catch (err) {
      setActionError(err.message)
      if (err.fields.reason) setReasonError(err.fields.reason)
    }
    setBusy(false)
  }

  return (
    <div className="page">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <h1 className="page-title">Spaces before visit</h1>
        <p className="hint" style={{ fontSize: 14 }}>
          Submitted spaces waiting for, or booked in for, a verification visit. Reject early here if the listing is
          clearly unsuitable.
        </p>
      </div>

      {doneMessage && <p className="success-message" role="status">{doneMessage}</p>}
      <ErrorMessage message={listError} />

      {listLoading ? (
        <Spinner />
      ) : items.length === 0 ? (
        !listError && <p className="hint" style={{ fontSize: 15 }}>No spaces are waiting for a visit.</p>
      ) : (
        <div className="admin-split">
          {/* The queue, waiting longest first */}
          <section className="card admin-queue-table" aria-label="Queue">
            <table>
              <thead>
                <tr>
                  <th scope="col">Space</th>
                  <th scope="col">Owner</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className={item.id === selectedId ? 'active' : undefined}>
                    <td>
                      <button
                        type="button"
                        className="admin-row-button"
                        aria-current={item.id === selectedId ? 'true' : undefined}
                        onClick={() => openSpace(item.id)}
                      >
                        {item.title}
                      </button>
                      <span className="hint">
                        {[item.categoryName, item.capacity && `${item.capacity} people`].filter(Boolean).join(' · ')}
                      </span>
                    </td>
                    <td>{item.owner.fullName}</td>
                    <td><QueueBadge space={item} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* The open space */}
          <section className="card admin-detail">
            <ErrorMessage message={detailError} />
            {!selected && !detailError && <Spinner />}
            {selected && (
              <>
                <div className="admin-detail-head">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <h2>{selected.title}</h2>
                    <p className="hint">
                      Submitted {formatDate(selected.submittedAt)} by {selected.owner.fullName}
                      {selected.owner.identityStatus === 'verified' && ' (identity verified)'} ·{' '}
                      {formatPhone(selected.owner.phone)}
                    </p>
                  </div>
                  <QueueBadge space={selected} />
                </div>

                {selected.photos.length > 0 && (
                  <div className="admin-photos">
                    {[...selected.photos]
                      .sort((a, b) => a.position - b.position)
                      .map((photo, index) => (
                        <a key={photo.id} href={assetUrl(photo.url)} target="_blank" rel="noreferrer">
                          <img src={assetUrl(photo.url)} alt={`Photo ${index + 1} of ${selected.title}`} />
                        </a>
                      ))}
                  </div>
                )}

                <div className="admin-space-info">
                  <dl className="admin-kv">
                    <dt>Category</dt>
                    <dd>{selected.categoryName}</dd>
                    <dt>Capacity</dt>
                    <dd>
                      {selected.capacity} people{selected.areaM2 ? ` · ${selected.areaM2} m²` : ''}
                    </dd>
                    <dt>Price</dt>
                    <dd>
                      {formatPrice(selected.hourlyPriceIqd)} / hour
                      {selected.securityDepositIqd ? ` · deposit ${formatPrice(selected.securityDepositIqd)}` : ''}
                    </dd>
                    <dt>Address</dt>
                    <dd>{[selected.addressText, selected.city].filter(Boolean).join(', ')}</dd>
                    <dt>Landmark</dt>
                    <dd>{selected.landmark}</dd>
                    <dt>Amenities</dt>
                    <dd>{[...selected.amenityNames, ...selected.extraFeatures].join(', ') || 'None'}</dd>
                    {selected.description && (
                      <>
                        <dt>Description</dt>
                        <dd>{selected.description}</dd>
                      </>
                    )}
                    {selected.visit && (
                      <>
                        <dt>Visit</dt>
                        <dd>
                          {formatDate(selected.visit.startsAt)}, {formatTime(selected.visit.startsAt)} ·{' '}
                          {MODE_NAMES[selected.visit.mode]}
                        </dd>
                      </>
                    )}
                    <dt>Declaration</dt>
                    <dd>
                      <StatusBadge status="approved" label={`Ownership confirmed ${formatShortDate(selected.ownershipDeclaredAt)}`} />
                    </dd>
                  </dl>
                  {selected.lat !== null && (
                    <div className="admin-map">
                      <MapPicker lat={selected.lat} lng={selected.lng} readOnly />
                    </div>
                  )}
                </div>

                <div className="admin-reject">
                  <TextArea
                    label="Reject before the visit (the owner sees the reason)"
                    name="reason"
                    rows={2}
                    placeholder="e.g. The photos show a residential bedroom, which isn't allowed"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    error={reasonError}
                  />
                  <div className="admin-reject-actions">
                    <Button variant="danger" onClick={reject} loading={busy}>Reject listing</Button>
                    <span className="hint">
                      {selected.visit
                        ? 'Rejecting also cancels the booked visit and frees its time.'
                        : 'Otherwise, no action is needed. The owner books a visit slot.'}
                    </span>
                  </div>
                  <ErrorMessage message={actionError} />
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
