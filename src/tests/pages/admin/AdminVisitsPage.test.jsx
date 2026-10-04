import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { admin, backendError, fakeApi, renderApp } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

afterEach(() => vi.restoreAllMocks())

// 8 Jan 2030 is a Tuesday. 13:00Z = 16:00 in Sulaimani.
const visits = [
  { id: 9, startsAt: '2030-01-08T13:00:00.000Z', endsAt: '2030-01-08T13:30:00.000Z', mode: 'video', spaceTitle: 'Podcast studio – Bakhtiary' },
  { id: 10, startsAt: '2030-01-09T07:00:00.000Z', endsAt: '2030-01-09T07:30:00.000Z', mode: 'in_person', spaceTitle: 'Training hall – Raparin' },
]

const visit = {
  id: 9, spaceId: 2, startsAt: '2030-01-08T13:00:00.000Z', endsAt: '2030-01-08T13:30:00.000Z', mode: 'video',
  meetingLink: null, status: 'scheduled',
  space: {
    id: 2, title: 'Podcast studio – Bakhtiary', categoryName: 'Podcast or recording studio', capacity: 4,
    addressText: 'Bakhtiary, street 40', landmark: 'Behind the petrol station', photos: [{ id: 3, url: '/p/3.jpg', position: 0 }],
  },
  owner: { id: 2, fullName: 'Shilan Omer', phone: '+9647509876543' },
}

// Office hours: Sunday 10–12 in person, Tuesday 15–17 video.
const hours = [
  { dayOfWeek: 0, startTime: '10:00', endTime: '12:00', mode: 'in_person' },
  { dayOfWeek: 2, startTime: '15:00', endTime: '17:00', mode: 'video' },
]

function visitsApi(more = {}) {
  fakeApi({
    'get /auth/me': { user: admin },
    'get /admin/visits': { items: visits },
    'get /admin/visits/9': { visit },
    'get /admin/visit-hours': { hours },
    ...more,
  })
}

async function openPage() {
  renderApp('/admin/visits')
  await screen.findByRole('heading', { level: 2, name: 'Podcast studio – Bakhtiary' })
}

// The office-hours row of one day.
function dayRow(dayName) {
  return screen.getByText(dayName, { selector: '.visits-hours-name' }).closest('.visits-hours-day')
}

describe('AdminVisitsPage', () => {
  it('lists the booked visits by day and opens the first one', async () => {
    visitsApi()
    await openPage()
    expect(screen.getByText('TUE 8 JAN')).toBeInTheDocument()
    expect(screen.getByText('WED 9 JAN')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Training hall – Raparin' })).toBeInTheDocument()
    expect(screen.getByText(/Owner: Shilan Omer · \+964 750 987 6543 · Tue 8 Jan 2030, 16:00/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Photo 1 of Podcast studio – Bakhtiary' })).toBeInTheDocument()
  })

  it('marks a booked visit whose time has passed as needing a result', async () => {
    const past = { ...visits[0], startsAt: '2020-01-08T13:00:00.000Z', endsAt: '2020-01-08T13:30:00.000Z' }
    visitsApi({ 'get /admin/visits': { items: [past] } })
    await openPage()
    expect(screen.getByText('Result needed')).toBeInTheDocument()
  })

  it('shows the weekly office hours with their visit type', async () => {
    visitsApi()
    await openPage()
    expect(within(dayRow('Sunday')).getByText('10:00 – 12:00 · In person')).toBeInTheDocument()
    expect(within(dayRow('Tuesday')).getByText('15:00 – 17:00 · Video call')).toBeInTheDocument()
    expect(within(dayRow('Friday')).getByText('No visits')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save office hours' })).toBeDisabled()
  })

  it('adds and removes office hours, then saves them all', async () => {
    visitsApi({ 'put /admin/visit-hours': (data) => ({ hours: data.hours }) })
    await openPage()
    await userEvent.click(screen.getByRole('button', { name: 'Add hours on Monday' }))
    await userEvent.selectOptions(screen.getByLabelText('From'), '16:00')
    await userEvent.selectOptions(screen.getByLabelText('To'), '18:30')
    await userEvent.selectOptions(screen.getByLabelText('Visit type'), 'video')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(within(dayRow('Monday')).getByText('16:00 – 18:30 · Video call')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Remove Sunday 10:00 to 12:00' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save office hours' }))
    expect(apiCall).toHaveBeenCalledWith('put', '/admin/visit-hours', {
      hours: [
        { dayOfWeek: 1, startTime: '16:00', endTime: '18:30', mode: 'video' },
        { dayOfWeek: 2, startTime: '15:00', endTime: '17:00', mode: 'video' },
      ],
    })
    expect(await screen.findByText('Office hours saved. Owners see the new times right away.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save office hours' })).toBeDisabled()
  })

  it('refuses office hours that end before they start or overlap', async () => {
    visitsApi()
    await openPage()
    await userEvent.click(screen.getByRole('button', { name: 'Add hours on Sunday' }))
    await userEvent.selectOptions(screen.getByLabelText('From'), '12:00')
    await userEvent.selectOptions(screen.getByLabelText('To'), '11:00')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByText('The end must be after the start.')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('From'), '11:00')
    await userEvent.selectOptions(screen.getByLabelText('To'), '13:00')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByText('These hours overlap hours you already added for this day.')).toBeInTheDocument()
  })

  it("shows the backend's refusal when a change would remove a booked visit", async () => {
    const message =
      'These hours remove a booked visit: Podcast studio – Bakhtiary, Tue 8 Jan 2030 at 16:00 (Video call). Keep that time until the visit has passed.'
    visitsApi({
      'put /admin/visit-hours': () => {
        throw backendError(409, message)
      },
    })
    await openPage()
    await userEvent.click(screen.getByRole('button', { name: 'Remove Tuesday 15:00 to 17:00' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save office hours' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('saves the meeting link of a video call', async () => {
    visitsApi({ 'patch /admin/visits/9': (data) => ({ visit: { ...visit, meetingLink: data.meetingLink } }) })
    await openPage()
    await userEvent.type(screen.getByLabelText('Meeting link (sent to the owner)'), 'https://meet.google.com/abc')
    await userEvent.click(screen.getByRole('button', { name: 'Save link' }))
    expect(apiCall).toHaveBeenCalledWith('patch', '/admin/visits/9', { meetingLink: 'https://meet.google.com/abc' })
    expect(await screen.findByText('Link saved. The owner sees it on their visit page.')).toBeInTheDocument()
  })

  it('approves only once all 3 checks are ticked', async () => {
    visitsApi({ 'post /admin/visits/9/complete': { visit: { ...visit, status: 'approved' } } })
    await openPage()
    const approve = screen.getByRole('button', { name: 'Approve and publish' })
    await userEvent.click(screen.getByRole('checkbox', { name: 'The space exists' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'It matches the photos' }))
    expect(approve).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Capacity is realistic' }))
    expect(approve).toBeEnabled()

    await userEvent.click(approve)
    expect(apiCall).toHaveBeenCalledWith('post', '/admin/visits/9/complete', {
      spaceExists: true, matchesPhotos: true, capacityRealistic: true, result: 'approved', notes: '',
    })
    expect(await screen.findByText('"Podcast studio – Bakhtiary" is now live.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Podcast studio – Bakhtiary' })).not.toBeInTheDocument()
    expect(screen.getByText('Open a booked visit on the left to record its result.')).toBeInTheDocument()
  })

  it('needs notes to reject, and sends the ticked checks with them', async () => {
    visitsApi({ 'post /admin/visits/9/complete': { visit: { ...visit, status: 'rejected' } } })
    await openPage()
    await userEvent.click(screen.getByRole('checkbox', { name: 'The space exists' }))
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }))
    expect(screen.getByText('Write what the owner should fix.')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText(/Notes/), 'Much smaller than the photos.')
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }))
    expect(apiCall).toHaveBeenCalledWith('post', '/admin/visits/9/complete', {
      spaceExists: true, matchesPhotos: false, capacityRealistic: false, result: 'rejected',
      notes: 'Much smaller than the photos.',
    })
    expect(await screen.findByText(/was rejected. The owner sees your notes/)).toBeInTheDocument()
  })
})
