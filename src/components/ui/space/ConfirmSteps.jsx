import { useState } from 'react'
import { formatPrice, formatTime } from '../../../utils/format'
import Button from '../form/Button'
import Icon from '../display/Icon'
import TextArea from '../form/TextArea'
import './ConfirmSteps.css'

// FR-15 / FR-16: the checklist on a booking page. Both people confirm each step, in this order:
//   check in → deposit paid → payment in cash → deposit returned → check out
// (the deposit steps only when there is one). Check-out is last, so a booking only moves to "Past"
// when nothing is left to do. Instead of returning the deposit, the owner may keep it with a reason;
// that also settles the deposit step (changed after your review, PLAN.md Phase 3.B).
//   <ConfirmSteps booking={booking} now={loadedAt} busy={step} onConfirm={(step) => …} onKeepDeposit={(reason) => …} />
// `now` is when the booking was loaded: the page shows what the backend allowed at that moment.
// The other person's confirmations appear when the page is loaded again (your choice, until 3.D).
// onKeepDeposit returns a promise of an error message ('' when it worked).
export default function ConfirmSteps({ booking, now, busy, onConfirm, onKeepDeposit }) {
  const [keeping, setKeeping] = useState(false) // the owner's "keep the deposit" form is open
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')

  const me = booking.myRole
  const them = me === 'owner' ? 'renter' : 'owner'
  const otherName = (me === 'owner' ? booking.renter : booking.owner).fullName.split(' ')[0]
  const price = formatPrice(booking.totalPriceIqd)
  const deposit = formatPrice(booking.depositIqd)
  const kept = booking.depositKept

  // For each step: its title, a short explanation, and the button text for each side.
  const steps = [
    {
      key: 'check_in', title: 'Check in',
      text: 'Opens 15 minutes before the start. Both of you confirm that the renter has arrived.',
      renter: "I've arrived", owner: 'The renter has arrived',
    },
    booking.depositIqd > 0 && {
      key: 'deposit_paid', title: `Deposit (${deposit})`,
      text: 'Paid in cash at check-in.',
      renter: 'I paid the deposit', owner: 'I received the deposit',
    },
    {
      key: 'payment', title: `Payment (${price})`,
      text: booking.paymentTiming === 'end' ? 'Paid in cash, before leaving.' : 'Paid in cash, at the start.',
      renter: `I paid ${price}`, owner: `I received ${price}`,
    },
    booking.depositIqd > 0 && {
      key: 'deposit_returned', title: 'Deposit back',
      text: 'Before the renter leaves, the owner checks the space and gives the deposit back in cash. If something is damaged, the owner can keep it and say why.',
      renter: 'I got my deposit back', owner: 'I returned the deposit',
    },
    {
      key: 'check_out', title: 'Check out',
      text: 'The last step, once the money is settled. Both of you confirm that the renter has left.',
      renter: "I've left the space", owner: 'The renter has left',
    },
  ].filter(Boolean)

  async function keep(event) {
    event.preventDefault()
    if (!reason.trim()) {
      setReasonError('Say why you are keeping the deposit.')
      return
    }
    const error = await onKeepDeposit(reason.trim())
    setReasonError(error)
    if (!error) setKeeping(false)
  }

  return (
    <ol className="confirm-steps">
      {steps.map((step, index) => {
        const mine = booking.confirmations[step.key][me]
        const theirs = booking.confirmations[step.key][them]
        const isKept = step.key === 'deposit_returned' && Boolean(kept)
        const done = Boolean(mine && theirs) || isKept
        const problem = stepProblem(booking, step.key, now)
        const canKeep = step.key === 'deposit_returned' && me === 'owner' && !kept && !mine && !problem
        return (
          <li key={step.key} className={done ? 'confirm-step confirm-step-done' : 'confirm-step'}>
            <span className={isKept ? 'confirm-step-number confirm-step-kept' : 'confirm-step-number'} aria-hidden="true">
              {done ? <Icon name={isKept ? 'alert' : 'check'} size={16} strokeWidth={3} /> : index + 1}
            </span>
            <div className="confirm-step-body">
              <strong>{step.title}</strong>
              {isKept ? (
                <span className="confirm-step-kept-text">
                  {me === 'owner' ? 'You kept the deposit' : `${otherName} kept your deposit`} at {formatTime(kept.at)}: “{kept.reason}”
                </span>
              ) : (
                <>
                  <span className="hint">{step.text}</span>
                  <div className="confirm-step-sides">
                    <span>You: {mine ? `confirmed at ${formatTime(mine)}` : 'not yet'}</span>
                    <span>{otherName}: {theirs ? `confirmed at ${formatTime(theirs)}` : 'not yet'}</span>
                  </div>
                </>
              )}

              {!isKept && !mine && !problem && !keeping && (
                <div className="confirm-step-buttons">
                  <Button size="sm" onClick={() => onConfirm(step.key)} loading={busy === step.key} disabled={Boolean(busy)}>
                    {step[me]}
                  </Button>
                  {canKeep && (
                    <Button size="sm" variant="secondary" onClick={() => setKeeping(true)} disabled={Boolean(busy)}>
                      I'm keeping the deposit
                    </Button>
                  )}
                </div>
              )}
              {canKeep && keeping && (
                <form className="confirm-step-keep" onSubmit={keep} noValidate>
                  <TextArea
                    label={`Why? ${otherName} will see this.`}
                    name="keepReason"
                    rows={2}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    error={reasonError}
                  />
                  <div className="confirm-step-buttons">
                    <Button type="submit" size="sm" variant="danger" loading={busy === 'keep'}>Keep the deposit</Button>
                    <Button size="sm" variant="ghost" onClick={() => setKeeping(false)} disabled={Boolean(busy)}>Back</Button>
                  </div>
                </form>
              )}
              {!isKept && !mine && problem && <span className="confirm-step-locked">{problem}</span>}
              {!isKept && mine && !theirs && <span className="hint">Waiting for {otherName}. Reload the page to see when they confirm.</span>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

// Why a step can't be confirmed at `now`, or '' when it can. The same rules as the backend's
// (PLAN.md, Phase 3.B), so the page only offers buttons that will work.
function stepProblem(booking, step, now) {
  const both = (s) => Boolean(booking.confirmations[s].renter && booking.confirmations[s].owner)
  const status = booking.status
  if (step === 'check_in') {
    if (!['accepted', 'in_progress'].includes(status)) return "Check-in isn't open for this booking."
    const opens = Date.parse(booking.startAt) - 15 * 60000
    if (now < opens) return `Opens at ${formatTime(new Date(opens).toISOString())}.`
    if (now >= Date.parse(booking.endAt)) return 'The booking time is over.'
    return ''
  }
  if (status !== 'in_progress') return status === 'completed' ? 'Not confirmed before the booking ended.' : 'After you both check in.'
  if (step === 'deposit_returned' && (!both('deposit_paid') || !both('payment'))) {
    return 'After you both confirm the deposit and the payment.'
  }
  if (step === 'check_out') {
    if (!both('payment')) return 'After you both confirm the payment.'
    if (booking.depositIqd > 0 && !both('deposit_returned') && !booking.depositKept) return 'After the deposit is returned (or kept by the owner).'
  }
  return ''
}
