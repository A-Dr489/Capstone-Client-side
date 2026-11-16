// A coloured pill for a status value from the API.
//   <StatusBadge status="published" />  ->  green "Published"
//   <StatusBadge status="waiting" label="Not confirmed" />  ->  amber, with your own text
// Unknown statuses fall back to a grey pill with the raw value.
const looks = {
  // spaces.status
  draft: ['grey', 'Draft'],
  published: ['green', 'Published'],
  paused: ['grey', 'Paused'],
  deleting: ['red', 'Being deleted'], // deleted after its last booking (Sprint 3 backend, 8 Nov 2026)
  removed: ['red', 'Removed'],
  // bookings.status
  pending: ['amber', 'Waiting for the owner'],
  accepted: ['green', 'Confirmed'],
  declined: ['red', 'Declined'],
  expired: ['grey', 'Expired'],
  cancelled: ['grey', 'Cancelled'],
  in_progress: ['blue', 'In progress'],
  completed: ['green', 'Completed'],
  timed_out: ['amber', 'Timed out'],
  missed: ['red', 'Missed'],
  // disputes.status (Phase 4.B)
  awaiting_response: ['amber', 'Waiting for a reply'],
  under_review: ['blue', 'Under review'],
  resolved: ['green', 'Resolved'],
  // availability_exceptions.kind
  blocked: ['red', 'Blocked'],
  extra: ['blue', 'Extra hours'],
  // a check on the user's account (the profile page: email confirmed or not)
  done: ['green', 'Done'],
  waiting: ['amber', 'Waiting'],
}

export default function StatusBadge({ status, label }) {
  const [color, text] = looks[status] || ['grey', status]
  return <span className={`badge badge-${color}`}>{label || text}</span>
}
