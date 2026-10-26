import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ConfirmSteps from '../../../../components/ui/space/ConfirmSteps'

const HOUR = 3600000
const NOW = Date.parse('2030-01-07T15:00:00Z') // 18:00 in Sulaimani
const STEPS = ['check_in', 'deposit_paid', 'payment', 'deposit_returned', 'check_out']

// A booking from 18:00 to 20:00 (Sulaimani). `done` lists the steps both people confirmed,
// `mineOnly` / `theirsOnly` the ones only one side confirmed.
function booking({ status = 'in_progress', myRole = 'owner', depositIqd = 20000, done = [], mineOnly = [], theirsOnly = [], startAt = NOW, depositKept = null } = {}) {
  const at = '2030-01-07T15:05:00Z' // 18:05
  const confirmations = Object.fromEntries(
    STEPS.map((step) => {
      const mine = done.includes(step) || mineOnly.includes(step) ? at : null
      const theirs = done.includes(step) || theirsOnly.includes(step) ? at : null
      return [step, myRole === 'owner' ? { owner: mine, renter: theirs } : { renter: mine, owner: theirs }]
    }),
  )
  return {
    status, myRole, depositIqd, totalPriceIqd: 24000, paymentTiming: 'start',
    startAt: new Date(startAt).toISOString(), endAt: new Date(startAt + 2 * HOUR).toISOString(),
    renter: { fullName: 'Sara Mahmoud' }, owner: { fullName: 'Shilan Omer' }, confirmations, depositKept,
  }
}

function rows() {
  return screen.getAllByRole('listitem')
}

describe('ConfirmSteps', () => {
  it('lists the five steps in order, without the deposit ones when there is no deposit', () => {
    const { unmount } = render(<ConfirmSteps booking={booking()} now={NOW} onConfirm={() => {}} />)
    expect(rows().map((row) => row.querySelector('strong').textContent)).toEqual([
      'Check in', 'Deposit (20,000 IQD)', 'Payment (24,000 IQD)', 'Deposit back', 'Check out',
    ])
    unmount()
    render(<ConfirmSteps booking={booking({ depositIqd: 0 })} now={NOW} onConfirm={() => {}} />)
    expect(rows().map((row) => row.querySelector('strong').textContent)).toEqual(['Check in', 'Payment (24,000 IQD)', 'Check out'])
  })

  it('opens check-in 15 minutes before the start', () => {
    render(<ConfirmSteps booking={booking({ status: 'accepted', startAt: NOW + HOUR })} now={NOW} onConfirm={() => {}} />)
    expect(within(rows()[0]).getByText('Opens at 18:45.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it("shows both people's confirmations and the button for the current step", async () => {
    const onConfirm = vi.fn()
    render(
      <ConfirmSteps booking={booking({ done: ['check_in'], theirsOnly: ['deposit_paid', 'payment'] })} now={NOW} onConfirm={onConfirm} />,
    )
    expect(within(rows()[0]).getByText('You: confirmed at 18:05')).toBeInTheDocument()
    expect(within(rows()[1]).getByText('You: not yet')).toBeInTheDocument()
    expect(within(rows()[1]).getByText('Sara: confirmed at 18:05')).toBeInTheDocument()
    // the owner's buttons; returning the deposit and check-out wait for the money
    expect(screen.getByRole('button', { name: 'I received 24,000 IQD' })).toBeInTheDocument()
    expect(within(rows()[3]).getByText('After you both confirm the deposit and the payment.')).toBeInTheDocument()
    expect(within(rows()[4]).getByText('After you both confirm the payment.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'I received the deposit' }))
    expect(onConfirm).toHaveBeenCalledWith('deposit_paid')
  })

  it('asks for the deposit back before check-out, and opens check-out once it is returned', () => {
    const { unmount } = render(
      <ConfirmSteps booking={booking({ myRole: 'renter', done: ['check_in', 'deposit_paid', 'payment'] })} now={NOW} onConfirm={() => {}} />,
    )
    expect(screen.getByRole('button', { name: 'I got my deposit back' })).toBeInTheDocument()
    expect(within(rows()[4]).getByText('After the deposit is returned (or kept by the owner).')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: "I'm keeping the deposit" })).not.toBeInTheDocument() // owners only
    unmount()
    render(<ConfirmSteps booking={booking({ myRole: 'renter', done: ['check_in', 'deposit_paid', 'payment', 'deposit_returned'] })} now={NOW} onConfirm={() => {}} />)
    expect(screen.getByRole('button', { name: "I've left the space" })).toBeInTheDocument()
  })

  it('lets the owner keep the deposit with a reason, which opens check-out', async () => {
    const onKeepDeposit = vi.fn(async () => '')
    render(<ConfirmSteps booking={booking({ done: ['check_in', 'deposit_paid', 'payment'] })} now={NOW} onConfirm={() => {}} onKeepDeposit={onKeepDeposit} />)
    await userEvent.click(screen.getByRole('button', { name: "I'm keeping the deposit" }))
    await userEvent.click(screen.getByRole('button', { name: 'Keep the deposit' }))
    expect(screen.getByText('Say why you are keeping the deposit.')).toBeInTheDocument()
    expect(onKeepDeposit).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Why? Sara will see this.'), 'The table is broken')
    await userEvent.click(screen.getByRole('button', { name: 'Keep the deposit' }))
    expect(onKeepDeposit).toHaveBeenCalledWith('The table is broken')
  })

  it('shows a kept deposit to the renter, and lets them check out', () => {
    const kept = { reason: 'The table is broken', at: '2030-01-07T16:40:00Z' }
    render(<ConfirmSteps booking={booking({ myRole: 'renter', done: ['check_in', 'deposit_paid', 'payment'], depositKept: kept })} now={NOW} onConfirm={() => {}} />)
    expect(within(rows()[3]).getByText('Shilan kept your deposit at 19:40: “The table is broken”')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'I got my deposit back' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: "I've left the space" })).toBeInTheDocument()
  })

  it('says it is waiting for the other person', () => {
    render(<ConfirmSteps booking={booking({ status: 'accepted', mineOnly: ['check_in'] })} now={NOW} onConfirm={() => {}} />)
    expect(within(rows()[0]).getByText('Waiting for Sara. Reload the page to see when they confirm.')).toBeInTheDocument()
  })

  it('offers nothing more on a completed booking', () => {
    render(<ConfirmSteps booking={booking({ status: 'completed', done: STEPS })} now={NOW + 3 * HOUR} onConfirm={() => {}} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
