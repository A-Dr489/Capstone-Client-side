import { describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { fakeApi, owner, renderApp } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))
vi.mock('../../../components/ui/map/MapPicker', () => ({ default: () => <div>Map</div> }))

const space = { id: 1, title: 'Quiet study room', minHours: 2, maxHours: 6, advanceNoticeHours: 3, bufferMinutes: 30 }
// Sun–Thu 17–22, Friday closed, Saturday 10–14 and 17–22 (as in the design)
const rules = [
  ...[0, 1, 2, 3, 4].map((day) => ({ dayOfWeek: day, startTime: '17:00', endTime: '22:00' })),
  { dayOfWeek: 6, startTime: '10:00', endTime: '14:00' },
  { dayOfWeek: 6, startTime: '17:00', endTime: '22:00' },
]
// Dates far in the future, so they always count as "upcoming". 21:00 UTC = midnight in Sulaimani.
const exceptions = [
  { id: 1, kind: 'blocked', startsAt: '2030-01-09T21:00:00.000Z', endsAt: '2030-01-10T21:00:00.000Z', note: 'Family event' },
  { id: 2, kind: 'extra', startsAt: '2030-01-15T06:00:00.000Z', endsAt: '2030-01-15T10:00:00.000Z', note: 'Exam week' },
  { id: 3, kind: 'blocked', startsAt: '2030-02-09T21:00:00.000Z', endsAt: '2030-02-19T21:00:00.000Z', note: '' },
  { id: 4, kind: 'blocked', startsAt: '2020-01-01T21:00:00.000Z', endsAt: '2020-01-02T21:00:00.000Z', note: 'Long ago' },
]

function availabilityApi(more = {}) {
  fakeApi({
    'get /auth/me': { user: owner },
    'get /spaces/1/manage': { space },
    'get /spaces/1/availability-rules': { rules },
    'get /spaces/1/exceptions': { items: exceptions },
    'put /spaces/1/availability-rules': (data) => ({ rules: data.rules }),
    'patch /spaces/1': (data) => ({ space: { ...space, ...data } }),
    ...more,
  })
}

async function openPage() {
  renderApp('/host/spaces/1/availability')
  await screen.findByRole('heading', { level: 1, name: 'Availability' })
}

// The row of one day (Sunday, Monday…)
function dayRow(name) {
  return screen.getByText(name, { selector: '.availability-day-name' }).closest('.availability-day')
}

function saveButton() {
  // The page has a save button at the top (desktop) and one at the bottom (phones); both do the same.
  return screen.getAllByRole('button', { name: 'Save availability' })[0]
}

describe('SpaceAvailabilityPage', () => {
  it('shows the weekly hours, closed days and booking rules', async () => {
    availabilityApi()
    await openPage()
    expect(screen.getByRole('link', { name: '← Quiet study room' })).toHaveAttribute('href', '/host')
    expect(within(dayRow('Sunday')).getByText('17:00 – 22:00')).toBeInTheDocument()
    expect(within(dayRow('Friday')).getByText('Closed all day')).toBeInTheDocument()
    expect(within(dayRow('Saturday')).getAllByText(/– /)).toHaveLength(2)
    expect(screen.getByLabelText('Shortest booking')).toHaveValue('2')
    expect(screen.getByLabelText('Buffer between bookings')).toHaveValue('30')
    // bookings can start on the half hour, so a 30-min buffer costs exactly 30 min
    expect(screen.getByText(/blocked until 19:30, so the next booking can start at 19:30/)).toBeInTheDocument()
  })

  it('keeps Save disabled until something really changes, including after changing it back', async () => {
    availabilityApi()
    await openPage()
    expect(saveButton()).toBeDisabled()

    await userEvent.selectOptions(screen.getByLabelText('Buffer between bookings'), '60')
    expect(saveButton()).toBeEnabled()

    await userEvent.selectOptions(screen.getByLabelText('Buffer between bookings'), '30') // back to the saved value
    expect(saveButton()).toBeDisabled()

    await userEvent.click(screen.getByRole('checkbox', { name: 'Friday open' })) // open with no hours: nothing to save yet
    expect(saveButton()).toBeDisabled()
  })

  it('accepts half-hour times but not a range shorter than an hour', async () => {
    availabilityApi()
    await openPage()
    await userEvent.click(screen.getByRole('button', { name: 'Add hours on Thursday' }))
    const row = within(dayRow('Thursday'))

    await userEvent.selectOptions(row.getByLabelText('From'), '08:30')
    await userEvent.selectOptions(row.getByLabelText('To'), '09:00')
    await userEvent.click(row.getByRole('button', { name: 'Add' }))
    expect(row.getByText('Open for at least 1 hour, since bookings last whole hours.')).toBeInTheDocument()

    await userEvent.selectOptions(row.getByLabelText('To'), '12:30')
    await userEvent.click(row.getByRole('button', { name: 'Add' }))
    expect(row.getByText('08:30 – 12:30')).toBeInTheDocument()
  })

  it('adds hours to a day', async () => {
    availabilityApi()
    await openPage()
    await userEvent.click(screen.getByRole('button', { name: 'Add hours on Thursday' }))
    const row = within(dayRow('Thursday'))
    await userEvent.selectOptions(row.getByLabelText('From'), '08:00')
    await userEvent.selectOptions(row.getByLabelText('To'), '12:00')
    await userEvent.click(row.getByRole('button', { name: 'Add' }))

    expect(row.getByText('08:00 – 12:00')).toBeInTheDocument()
    // shown in both save bars (top for desktop, bottom for phones)
    expect(screen.getAllByText('You have unsaved changes.')).toHaveLength(2)
  })

  it('refuses hours that end before they start, or overlap', async () => {
    availabilityApi()
    await openPage()
    await userEvent.click(screen.getByRole('button', { name: 'Add hours on Monday' }))
    const row = within(dayRow('Monday'))

    await userEvent.selectOptions(row.getByLabelText('From'), '12:00')
    await userEvent.selectOptions(row.getByLabelText('To'), '10:00')
    await userEvent.click(row.getByRole('button', { name: 'Add' }))
    expect(row.getByText('The end must be after the start.')).toBeInTheDocument()

    await userEvent.selectOptions(row.getByLabelText('From'), '20:00')
    await userEvent.selectOptions(row.getByLabelText('To'), '23:00')
    await userEvent.click(row.getByRole('button', { name: 'Add' }))
    expect(row.getByText('These hours overlap hours you already added for this day.')).toBeInTheDocument()
  })

  it('saves only the open days, then the booking rules as numbers', async () => {
    availabilityApi()
    await openPage()
    await userEvent.click(screen.getByRole('button', { name: 'Remove Saturday 10:00 to 14:00' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sunday open' })) // close Sunday
    await userEvent.selectOptions(screen.getByLabelText('Buffer between bookings'), '0')
    await userEvent.click(saveButton())

    const [, , body] = apiCall.mock.calls.find(([m, u]) => m === 'put' && u === '/spaces/1/availability-rules')
    expect(body.rules).toEqual([
      ...[1, 2, 3, 4].map((day) => ({ dayOfWeek: day, startTime: '17:00', endTime: '22:00' })),
      { dayOfWeek: 6, startTime: '17:00', endTime: '22:00' },
    ])
    expect(apiCall).toHaveBeenCalledWith('patch', '/spaces/1', {
      minHours: 2,
      maxHours: 6,
      advanceNoticeHours: 3,
      bufferMinutes: 0,
    })
    expect(await screen.findByText('Availability saved.')).toBeInTheDocument()
  })

  it('needs hours on an open day, and a longest booking ≥ the shortest', async () => {
    availabilityApi()
    await openPage()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Friday open' })) // open, but no hours
    await userEvent.selectOptions(screen.getByLabelText('Shortest booking'), '8')
    await userEvent.click(saveButton())

    expect(within(dayRow('Friday')).getByText('Add hours, or untick Open.')).toBeInTheDocument()
    expect(screen.getByText("The longest booking can't be shorter than the shortest.")).toBeInTheDocument()
    expect(apiCall).not.toHaveBeenCalledWith('put', '/spaces/1/availability-rules', expect.anything())
  })

  it('lists upcoming blocked dates and extra hours, but not past ones', async () => {
    availabilityApi()
    await openPage()
    expect(screen.getByText('Thu 10 Jan 2030')).toBeInTheDocument() // one whole day
    expect(screen.getByText('Family event')).toBeInTheDocument()
    expect(screen.getByText('09:00 – 13:00')).toBeInTheDocument() // extra hours
    expect(screen.getByText('Sun 10 Feb 2030 – Tue 19 Feb 2030')).toBeInTheDocument() // several days
    expect(screen.queryByText('Long ago')).not.toBeInTheDocument()
  })

  it('adds a blocked period of several days as whole days', async () => {
    availabilityApi({
      'post /spaces/1/exceptions': (data) => ({ exception: { id: 9, ...data } }),
    })
    await openPage()
    await userEvent.type(screen.getByLabelText('From date'), '2030-03-10')
    await userEvent.type(screen.getByLabelText('To date (optional)'), '2030-03-12')
    expect(screen.getByLabelText('From')).toBeDisabled() // several days → All day only
    await userEvent.type(screen.getByLabelText('Note (optional)'), 'Holiday')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))

    expect(apiCall).toHaveBeenCalledWith('post', '/spaces/1/exceptions', {
      kind: 'blocked',
      startsAt: '2030-03-09T21:00:00.000Z', // 10 Mar 00:00 in Sulaimani
      endsAt: '2030-03-12T21:00:00.000Z', // the end of 12 Mar
      note: 'Holiday',
    })
    expect(await screen.findByText('Sun 10 Mar 2030 – Tue 12 Mar 2030')).toBeInTheDocument()
  })

  it('adds extra hours on one day, and checks the times', async () => {
    availabilityApi({
      'post /spaces/1/exceptions': (data) => ({ exception: { id: 9, ...data } }),
    })
    await openPage()
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'extra')
    expect(screen.queryByLabelText('To date (optional)')).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Date'), '2030-03-15') // a Friday, normally closed
    await userEvent.selectOptions(screen.getByLabelText('From'), '10:00')
    await userEvent.selectOptions(screen.getByLabelText('To'), '09:00')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByText('The end must be after the start.')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('To'), '10:30')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByText('Extra hours must last at least 1 hour.')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('To'), '14:00')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(apiCall).toHaveBeenCalledWith('post', '/spaces/1/exceptions', {
      kind: 'extra',
      startsAt: '2030-03-15T07:00:00.000Z',
      endsAt: '2030-03-15T11:00:00.000Z',
    }) // an empty note is left out
  })

  it('refuses a period that overlaps one already added (no double-blocked days)', async () => {
    availabilityApi()
    await openPage()
    await userEvent.type(screen.getByLabelText('From date'), '2030-01-10') // already blocked all day
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))

    expect(screen.getByRole('alert')).toHaveTextContent('This overlaps a blocked period you already added (Thu 10 Jan 2030, All day)')
    expect(apiCall).not.toHaveBeenCalledWith('post', '/spaces/1/exceptions', expect.anything())
  })

  it('refuses extra hours inside the normal weekly hours of that day', async () => {
    availabilityApi()
    await openPage()
    await userEvent.selectOptions(screen.getByLabelText('Type'), 'extra')
    await userEvent.type(screen.getByLabelText('Date'), '2030-03-17') // a Sunday, normally open 17:00–22:00
    await userEvent.selectOptions(screen.getByLabelText('From'), '18:00')
    await userEvent.selectOptions(screen.getByLabelText('To'), '23:00')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))

    expect(screen.getByText('Sunday is normally open 17:00 – 22:00. Extra hours must be outside these times.')).toBeInTheDocument()
    expect(apiCall).not.toHaveBeenCalledWith('post', '/spaces/1/exceptions', expect.anything())
  })

  it('refuses a date that has passed', async () => {
    availabilityApi()
    await openPage()
    await userEvent.type(screen.getByLabelText('From date'), '2020-05-01')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByText('This date has passed.')).toBeInTheDocument()
  })

  it('removes a blocked date at once', async () => {
    availabilityApi({ 'delete /spaces/1/exceptions/1': { ok: true } })
    await openPage()
    await userEvent.click(screen.getByRole('button', { name: 'Remove blocked Thu 10 Jan 2030' }))
    expect(apiCall).toHaveBeenCalledWith('delete', '/spaces/1/exceptions/1')
    expect(screen.queryByText('Family event')).not.toBeInTheDocument()
  })
})
