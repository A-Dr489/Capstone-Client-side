// A coloured pill for a status value from the API.
//   <StatusBadge status="awaiting_visit" />  ->  amber "Awaiting visit"
// Unknown statuses fall back to a grey pill with the raw value.
const looks = {
  // spaces.status
  draft: ['grey', 'Draft'],
  awaiting_visit: ['amber', 'Awaiting visit'],
  visit_scheduled: ['blue', 'Visit scheduled'],
  published: ['green', 'Published'],
  paused: ['grey', 'Paused'],
  rejected: ['red', 'Rejected'],
  removed: ['red', 'Removed'],
  // users.identity_status
  unverified: ['grey', 'Not verified'],
  pending: ['amber', 'In review'],
  verified: ['green', 'Verified'],
  // identity_verifications.status (admin queue)
  approved: ['green', 'Approved'],
  resubmitted: ['blue', 'Resubmitted'],
  // availability_exceptions.kind
  blocked: ['red', 'Blocked'],
  extra: ['blue', 'Extra hours'],
  // visit slots
  free: ['grey', 'Free'],
  booked: ['blue', 'Booked'],
}

export default function StatusBadge({ status, label }) {
  const [color, text] = looks[status] || ['grey', status]
  return <span className={`badge badge-${color}`}>{label || text}</span>
}
