import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../../utils/apiCall'
import AvailabilityCalendar from '../../../../components/ui/space/AvailabilityCalendar'
import { sulaimaniDate } from '../../../../utils/format'
import { timeOf } from '../../../../utils/time'

vi.mock('../../../../utils/apiCall', () => ({ default: vi.fn() }))

function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)
}

// A week where every day is open 17:00–20:00, and the first day has 18:00–19:00 booked.
function week(from) {
  return {
    days: Array.from({ length: 7 }, (_, d) => ({
      date: addDays(from, d),
      slots: Array.from({ length: 48 }, (_, i) => {
        let status = i >= 34 && i < 40 ? 'free' : 'closed'
        if (d === 0 && (i === 36 || i === 37)) status = 'booked'
        return { start: timeOf(i * 30), status }
      }),
    })),
  }
}

describe('AvailabilityCalendar', () => {
  it('draws only the open hours, with free, booked and closed slots', async () => {
    apiCall.mockImplementation(async (method, url, data, query) => week(query.from))
    const { container } = render(<AvailabilityCalendar spaceId="s1" />)

    const today = sulaimaniDate()
    expect(await screen.findAllByRole('columnheader')).toHaveLength(8) // time + 7 days
    expect(apiCall).toHaveBeenCalledWith('get', '/spaces/s1/calendar', null, { from: today, days: 7 })

    // rows 17:00 … 19:30 only
    expect(screen.getAllByRole('rowheader').map((th) => th.textContent)).toEqual(['17:00', '17:30', '18:00', '18:30', '19:00', '19:30'])
    expect(container.querySelectorAll('td.calendar-booked')).toHaveLength(2)
    expect(container.querySelectorAll('td.calendar-free')).toHaveLength(7 * 6 - 2)
    expect(screen.getAllByLabelText(/18:00: Booked/)).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Previous week' })).toBeDisabled() // can't go before today
  })

  it('moves a week forward and back', async () => {
    apiCall.mockImplementation(async (method, url, data, query) => week(query.from))
    render(<AvailabilityCalendar spaceId="s1" />)
    const today = sulaimaniDate()
    await screen.findAllByRole('rowheader')

    await userEvent.click(screen.getByRole('button', { name: 'Next week' }))
    await screen.findAllByRole('rowheader')
    expect(apiCall).toHaveBeenLastCalledWith('get', '/spaces/s1/calendar', null, { from: addDays(today, 7), days: 7 })

    await userEvent.click(screen.getByRole('button', { name: 'Previous week' }))
    await screen.findAllByRole('rowheader')
    expect(apiCall).toHaveBeenLastCalledWith('get', '/spaces/s1/calendar', null, { from: today, days: 7 })
  })

  it('"Next week" stops 4 weeks after the current one', async () => {
    apiCall.mockImplementation(async (method, url, data, query) => week(query.from))
    render(<AvailabilityCalendar spaceId="s1" />)
    const today = sulaimaniDate()
    for (let i = 0; i < 4; i++) {
      await screen.findAllByRole('rowheader')
      await userEvent.click(screen.getByRole('button', { name: 'Next week' }))
    }
    await screen.findAllByRole('rowheader')
    expect(apiCall).toHaveBeenLastCalledWith('get', '/spaces/s1/calendar', null, { from: addDays(today, 28), days: 7 })
    expect(screen.getByRole('button', { name: 'Next week' })).toBeDisabled()
    expect(screen.getByText(/up to 5 weeks ahead/)).toBeInTheDocument()
  })

  it('says so when the space is closed all week', async () => {
    apiCall.mockImplementation(async (method, url, data, query) => ({
      days: week(query.from).days.map((day) => ({ ...day, slots: day.slots.map((s) => ({ ...s, status: 'closed' })) })),
    }))
    render(<AvailabilityCalendar spaceId="s1" />)
    expect(await screen.findByText(/isn't open on any of these days/)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows an error from the backend', async () => {
    apiCall.mockRejectedValue(new Error('Space not found'))
    render(<AvailabilityCalendar spaceId="s1" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Space not found')
  })
})
