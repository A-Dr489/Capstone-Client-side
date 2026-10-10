import { useEffect, useState } from 'react'
import apiCall from '../../utils/apiCall'
import assetUrl from '../../utils/assetUrl'
import { formatDate, formatPhone, formatTime } from '../../utils/format'
import Avatar from '../../components/ui/Avatar'
import Button from '../../components/ui/Button'
import ErrorMessage from '../../components/ui/ErrorMessage'
import Icon from '../../components/ui/Icon'
import Spinner from '../../components/ui/Spinner'
import StatusBadge from '../../components/ui/StatusBadge'
import TextArea from '../../components/ui/TextArea'
import './AdminIdentityPage.css'

const tabs = [
  { status: 'pending', label: 'Pending' },
  { status: 'approved', label: 'Approved' },
  { status: 'rejected', label: 'Rejected' },
]

// One click fills the reason box; the admin can still edit the text.
const quickReasons = [
  { label: 'Photo is blurry', text: 'The photo is blurry. Please retake it in good light.' },
  { label: "Name doesn't match the account", text: "The name on the ID doesn't match the name on your account." },
  { label: 'ID has expired', text: 'The ID has expired. Please upload a valid ID.' },
]

// FR-03 / FR-20: the admin's queue of owner ID submissions.
// Left: the list for the chosen tab. Right: the open submission with both photos and the decision.
export default function AdminIdentityPage() {
  const [status, setStatus] = useState('pending')
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0) // how many the tab has in all (the list shows up to 100)
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState('')

  const [selectedId, setSelectedId] = useState(null)
  const [selected, setSelected] = useState(null) // the opened submission, with photo links
  const [detailError, setDetailError] = useState('')

  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState('') // '' | 'approve' | 'reject'
  const [doneMessage, setDoneMessage] = useState('')

  // Load the list whenever the tab changes, and open its first submission.
  useEffect(() => {
    apiCall('get', '/admin/identity', null, { status, limit: 100 })
      .then((data) => {
        setItems(data.items)
        setTotal(data.total)
        setSelectedId(data.items.length > 0 ? data.items[0].id : null)
      })
      .catch((err) => setListError(err.message))
      .finally(() => setListLoading(false))
  }, [status])

  // Load the opened submission. The photo links in the answer expire after 5 minutes,
  // so they are fetched each time a submission is opened.
  useEffect(() => {
    if (!selectedId) return
    apiCall('get', `/admin/identity/${selectedId}`)
      .then((data) => setSelected(data.verification))
      .catch((err) => setDetailError(err.message))
  }, [selectedId])

  function changeTab(newStatus) {
    if (newStatus === status) return
    setStatus(newStatus)
    setItems([])
    setListLoading(true)
    setListError('')
    setDoneMessage('')
    openSubmission(null)
  }

  function openSubmission(id) {
    setSelectedId(id)
    setSelected(null)
    setDetailError('')
    setReason('')
    setReasonError('')
    setActionError('')
  }

  // After a decision: drop the submission from the pending list and open the next one.
  function finishDecision(message) {
    const remaining = items.filter((item) => item.id !== selectedId)
    setItems(remaining)
    setTotal(total - 1)
    setDoneMessage(message)
    openSubmission(remaining.length > 0 ? remaining[0].id : null)
  }

  async function approve() {
    setActionError('')
    setBusy('approve')
    try {
      await apiCall('post', `/admin/identity/${selectedId}/approve`)
      finishDecision(`${selected.user.fullName}'s ID was approved.`)
    } catch (err) {
      setActionError(err.message)
    }
    setBusy('')
  }

  async function reject() {
    if (!reason.trim()) {
      setReasonError('Write a reason, so the user knows what to fix.')
      return
    }
    setReasonError('')
    setActionError('')
    setBusy('reject')
    try {
      await apiCall('post', `/admin/identity/${selectedId}/reject`, { reason: reason.trim() })
      finishDecision(`${selected.user.fullName}'s ID was rejected. They can upload it again.`)
    } catch (err) {
      setActionError(err.message)
      if (err.fields.reason) setReasonError(err.fields.reason)
    }
    setBusy('')
  }

  return (
    <div className="page">
      <h1 className="page-title">Owner identity checks</h1>

      <div className="admin-tabs" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.status}
            type="button"
            role="tab"
            aria-selected={tab.status === status}
            className={tab.status === status ? 'admin-tab active' : 'admin-tab'}
            onClick={() => changeTab(tab.status)}
          >
            {tab.label}
            {tab.status === status && !listLoading && ` (${total})`}
          </button>
        ))}
      </div>

      {doneMessage && <p className="success-message" role="status">{doneMessage}</p>}
      <ErrorMessage message={listError} />

      {listLoading ? (
        <Spinner />
      ) : items.length === 0 ? (
        !listError && <p className="hint" style={{ fontSize: 15 }}>Nothing here right now.</p>
      ) : (
        <div className="identity-layout">
          {/* The queue */}
          <section className="card identity-queue" aria-label="Queue">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={item.id === selectedId ? 'identity-item active' : 'identity-item'}
                aria-current={item.id === selectedId ? 'true' : undefined}
                onClick={() => openSubmission(item.id)}
              >
                <span className="identity-item-top">
                  <strong>{item.user.fullName}</strong>
                  {item.isResubmission && item.status === 'pending' && <StatusBadge status="resubmitted" label="Resubmitted" />}
                </span>
                <span className="hint">{item.user.email}</span>
                <span className="hint">
                  {item.status === 'pending'
                    ? `Submitted ${formatDate(item.createdAt)}, ${formatTime(item.createdAt)}`
                    : `Reviewed ${formatDate(item.reviewedAt)}`}
                </span>
              </button>
            ))}
          </section>

          {/* The open submission */}
          <section className="card identity-detail">
            <ErrorMessage message={detailError} />
            {!selected && !detailError && <Spinner />}
            {selected && (
              <>
                <div className="identity-person">
                  <Avatar user={selected.user} size={56} />
                  <div className="identity-person-text">
                    <h2>{selected.user.fullName}</h2>
                    <p className="hint">
                      {selected.user.email} · {formatPhone(selected.user.phone)} · joined {formatDate(selected.user.createdAt)}
                    </p>
                  </div>
                  {selected.user.emailVerified ? (
                    <StatusBadge status="verified" label="Email confirmed" />
                  ) : (
                    <StatusBadge status="pending" label="Email not confirmed" />
                  )}
                </div>

                {selected.previousRejectionReason && (
                  <div className="identity-previous">
                    <strong>Previous rejection:</strong> "{selected.previousRejectionReason}"
                  </div>
                )}

                <div className="grid-2">
                  {[
                    ['ID front', assetUrl(selected.idFrontUrl)],
                    ['ID back', assetUrl(selected.idBackUrl)],
                  ].map(([name, url]) => (
                    <div key={name} className="identity-photo">
                      <img src={url} alt={`${name} of ${selected.user.fullName}`} />
                      <a href={url} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                        Open full size
                      </a>
                    </div>
                  ))}
                </div>

                <p className="hint">
                  Images load through private links that expire after 5 minutes. Only people who want to list a space
                  are checked. Make sure the name on the ID matches the account and the ID has not expired.
                </p>

                {selected.status === 'pending' ? (
                  <div className="identity-decision">
                    <div className="identity-approve">
                      <span className="label">Everything matches?</span>
                      <Button onClick={approve} loading={busy === 'approve'} disabled={busy !== ''}>
                        <Icon name="check" size={18} strokeWidth={2.5} /> Approve
                      </Button>
                    </div>
                    <div className="identity-reject">
                      <TextArea
                        label="Or reject with a reason (the user sees it)"
                        name="reason"
                        rows={2}
                        placeholder="Explain what the user should fix"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        error={reasonError}
                      />
                      <div className="identity-picks" aria-label="Quick reasons">
                        {quickReasons.map((quick) => (
                          <button key={quick.label} type="button" className="identity-pick" onClick={() => setReason(quick.text)}>
                            {quick.label}
                          </button>
                        ))}
                      </div>
                      <div>
                        <Button variant="danger" onClick={reject} loading={busy === 'reject'} disabled={busy !== ''}>
                          Reject
                        </Button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="identity-previous">
                    {selected.status === 'approved' ? (
                      <><strong>Approved</strong> on {formatDate(selected.reviewedAt)}.</>
                    ) : (
                      <><strong>Rejected</strong> on {formatDate(selected.reviewedAt)}: "{selected.rejectionReason}"</>
                    )}
                  </div>
                )}
                <ErrorMessage message={actionError} />
              </>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
