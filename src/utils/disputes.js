// Labels shared by the dispute and report pages (PLAN.md, Phase 4.B).

// The problem types each side can pick (your choices, 16 Nov 2026). The two lists share the codes
// where the meaning is the same: no_show = "the other person didn't come", deposit, payment, other.
export const OWNER_KINDS = [
  { value: 'damage', label: 'Damage' },
  { value: 'house_rules', label: 'House rules broken' },
  { value: 'no_show', label: "No-show (the renter didn't come)" },
  { value: 'deposit', label: 'Deposit' },
  { value: 'payment', label: 'Payment (cash not paid, or not as agreed)' },
  { value: 'other', label: 'Other' },
]
export const RENTER_KINDS = [
  { value: 'not_as_described', label: 'Space not as described' },
  { value: 'no_show', label: "Owner didn't show up, or I couldn't get in" },
  { value: 'deposit', label: 'Deposit (kept unfairly or not returned)' },
  { value: 'payment', label: 'Payment (asked for more than agreed)' },
  { value: 'cleanliness', label: 'Cleanliness or safety' },
  { value: 'other', label: 'Other' },
]

// A short name for any type, for titles and the admin's table.
const SHORT = {
  damage: 'Damage',
  house_rules: 'House rules broken',
  no_show: 'No-show',
  deposit: 'Deposit',
  payment: 'Payment',
  not_as_described: 'Space not as described',
  cleanliness: 'Cleanliness or safety',
  other: 'Other',
}
export function kindLabel(kind) {
  return SHORT[kind] || kind
}

// The reasons for the general Report button (profiles, spaces, messages).
export const REPORT_REASONS = [
  { value: 'misleading', label: 'Fake or misleading' },
  { value: 'inappropriate', label: 'Offensive or inappropriate' },
  { value: 'harassment', label: 'Harassment or threats' },
  { value: 'scam', label: 'Spam or scam' },
  { value: 'other', label: 'Something else' },
]

export const MAX_EVIDENCE_PHOTOS = 5
