import assetUrl from '../../../utils/assetUrl'
import { formatDate, formatTime } from '../../../utils/format'
import Avatar from '../display/Avatar'
import './DisputeParts.css'

// Pieces of a dispute (Phase 4.B), shown to its two people (DisputeDetailsPage) and to the admin.

// One side's statement: who, when, the text and the photos (each opens full size in a new tab).
//   <DisputeStatement title="Sara's report" person={dispute.renter} statement={dispute.statement} />
export function DisputeStatement({ title, person, statement }) {
  return (
    <article className="dispute-statement">
      <header>
        <Avatar user={person} size={36} />
        <div>
          <strong>{title}</strong>
          <span className="hint">{formatDate(statement.at)}, {formatTime(statement.at)}</span>
        </div>
      </header>
      <p className="dispute-text">{statement.text}</p>
      {statement.photos.length > 0 && (
        <div className="dispute-photos">
          {statement.photos.map((photo, i) => (
            <a key={photo.id} href={assetUrl(photo.url)} target="_blank" rel="noreferrer">
              <img src={assetUrl(photo.url)} alt={`${title}, photo ${i + 1}`} />
            </a>
          ))}
        </div>
      )}
    </article>
  )
}

// The admin's decision: the text and what was done to the person at fault, if anything. The admin
// has no power over money (your rule): only a strike, a suspension (a booking block for some days)
// or a ban.
//   <DisputeResolution dispute={dispute} />
export function DisputeResolution({ dispute }) {
  const r = dispute.resolution
  return (
    <div className="dispute-resolution">
      <p className="dispute-text">{r.decision}</p>
      {r.action && <p className="dispute-action">{actionText(dispute)}</p>}
      <span className="hint">Decided {formatDate(r.at)}, {formatTime(r.at)}</span>
    </div>
  )
}

function actionText(dispute) {
  const r = dispute.resolution
  const who = `${dispute[r.target].fullName} (the ${r.target})`
  if (r.action === 'strike') return `${who} received a strike.`
  if (r.action === 'suspend') return `${who} can't book or take bookings for ${r.suspendDays} ${r.suspendDays === 1 ? 'day' : 'days'}.`
  return `${who} was banned from RoomBnB.`
}
