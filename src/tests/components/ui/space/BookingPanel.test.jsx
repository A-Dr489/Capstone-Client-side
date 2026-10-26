import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext } from '../../../../contexts/AuthContext'
import apiCall from '../../../../utils/apiCall'
import { addDays, sulaimaniDate } from '../../../../utils/format'
import { timeOf } from '../../../../utils/time'
import BookingPanel from '../../../../components/ui/space/BookingPanel'
import { backendError, fakeApi, renter } from '../../../testUtils'

vi.mock('../../../../utils/apiCall', () => ({ default: vi.fn() }))

const space = {
  id: 's1', capacity: 4, minHours: 1, maxHours: 3, hourlyPriceIqd: 10000, requiresApproval: false,
  owner: { id: 'u9', fullName: 'Shilan Ahmed' },
}
const tomorrow = addDays(sulaimaniDate(), 1)

// Two days of half hours: free from 17:00 to 20:00 on the first day, closed otherwise.
function calendar() {
  const day = (date, free) => ({
    date,
    slots: Array.from({ length: 48 }, (_, i) => ({ start: timeOf(i * 30), status: free(i) ? 'free' : 'closed' })),
  })
  return { days: [day(tomorrow, (i) => i >= 34 && i < 40), day(addDays(tomorrow, 1), () => false)] }
}

function renderPanel(user = renter, props = space) {
  return render(
    <AuthContext.Provider value={{ user }}>
      <MemoryRouter initialEntries={['/spaces/s1']}>
        <Routes>
          <Route path="/spaces/s1" element={<BookingPanel space={props} />} />
          <Route path="/bookings/:id" element={<h1>Booking page</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

function answers(more = {}) {
  fakeApi({
    'get /spaces/s1/calendar': calendar(),
    'post /bookings/quote': (body) => {
      const hours = (Date.parse(body.endAt) - Date.parse(body.startAt)) / 3600000
      return { hours, totalPriceIqd: hours * 10000, depositIqd: 5000, requiresApproval: false, available: true, reason: null }
    },
    ...more,
  })
}

async function choose(hours, start) {
  await userEvent.type(screen.getByLabelText('Date'), tomorrow)
  await userEvent.selectOptions(screen.getByLabelText('For'), hours)
  await waitFor(() => expect(screen.getByLabelText('Start time')).toBeEnabled())
  await userEvent.selectOptions(screen.getByLabelText('Start time'), start)
}

describe('BookingPanel', () => {
  it('asks a visitor to log in', () => {
    fakeApi({})
    renderPanel(null)
    expect(screen.getByRole('link', { name: 'Log in to book' })).toHaveAttribute('href', '/login')
  })

  it("doesn't let the owner book their own space", () => {
    fakeApi({})
    renderPanel({ ...renter, id: 'u9' })
    expect(screen.getByText("This is your space, so you can't book it.")).toBeInTheDocument()
  })

  it('asks for a confirmed email first', () => {
    fakeApi({})
    renderPanel({ ...renter, emailVerified: false })
    expect(screen.getByRole('button', { name: 'Book now' })).toBeDisabled()
    expect(screen.getByText(/Confirm your email address to book/)).toBeInTheDocument()
  })

  it('offers only the start times where the whole length is free', async () => {
    answers()
    renderPanel()
    await userEvent.type(screen.getByLabelText('Date'), tomorrow)
    await waitFor(() => expect(screen.getByLabelText('Start time')).toBeEnabled())
    // free 17:00–20:00, so 1 hour can start at 17:00 … 19:00
    const times = (select) => [...select.options].map((o) => o.value).filter(Boolean)
    expect(times(screen.getByLabelText('Start time'))).toEqual(['17:00', '17:30', '18:00', '18:30', '19:00'])
    expect(apiCall).toHaveBeenCalledWith('get', '/spaces/s1/calendar', null, { from: tomorrow, days: 2 })

    await userEvent.selectOptions(screen.getByLabelText('For'), '3')
    expect(times(screen.getByLabelText('Start time'))).toEqual(['17:00'])
  })

  it('shows the price, then books instantly and opens the booking', async () => {
    answers({ 'post /bookings': { booking: { id: 'b7' } } })
    renderPanel()
    await choose('2', '18:00')

    expect(await screen.findByText('20,000 IQD')).toBeInTheDocument()
    expect(screen.getByText('2 hours × 10,000 IQD')).toBeInTheDocument()
    expect(screen.getByText('5,000 IQD')).toBeInTheDocument() // the deposit
    await userEvent.clear(screen.getByLabelText('People'))
    await userEvent.type(screen.getByLabelText('People'), '3')
    await userEvent.type(screen.getByLabelText('What is it for? (optional)'), ' Study group ')
    await userEvent.click(screen.getByRole('button', { name: 'Book now' }))

    expect(await screen.findByRole('heading', { name: 'Booking page' })).toBeInTheDocument()
    const [, , body] = apiCall.mock.calls.find(([m, u]) => m === 'post' && u === '/bookings')
    // 18:00 in Sulaimani is 15:00 UTC
    expect(body).toEqual({
      spaceId: 's1', startAt: `${tomorrow}T15:00:00.000Z`, endAt: `${tomorrow}T17:00:00.000Z`, attendees: 3, purpose: 'Study group',
    })
  })

  it('says "Send request" when the owner approves each booking', () => {
    fakeApi({})
    renderPanel(renter, { ...space, requiresApproval: true })
    expect(screen.getByText(/The owner approves each request/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send request' })).toBeDisabled()
  })

  it("can't book when the quote says the hours aren't available", async () => {
    answers({
      'post /bookings/quote': { hours: 1, totalPriceIqd: 10000, depositIqd: 0, requiresApproval: false, available: false, reason: "Some of these hours aren't free." },
    })
    renderPanel()
    await choose('1', '17:00')
    expect(await screen.findByText("Some of these hours aren't free.")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Book now' })).toBeDisabled()
  })

  it('shows the error and loads the free times again when someone else took the hours', async () => {
    answers({
      'post /bookings': () => {
        throw backendError(409, 'These hours are no longer free. Choose another time.')
      },
    })
    renderPanel()
    await choose('1', '17:00')
    await screen.findByText('10,000 IQD')
    const calendarCalls = () => apiCall.mock.calls.filter(([, u]) => u === '/spaces/s1/calendar').length
    const before = calendarCalls()
    await userEvent.click(screen.getByRole('button', { name: 'Book now' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('These hours are no longer free')
    await waitFor(() => expect(calendarCalls()).toBe(before + 1))
  })
})
