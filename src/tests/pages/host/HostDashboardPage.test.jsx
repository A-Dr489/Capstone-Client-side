import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { fakeApi, owner, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))

afterEach(() => vi.restoreAllMocks())

function card(id, status, extra = {}) {
  return {
    id, status, title: `Space ${id}`, categoryName: 'Study room', capacity: 6, city: 'Sulaimani', hourlyPriceIqd: 15000,
    coverPhotoUrl: null, rejectionReason: null, publishedAt: null, updatedAt: '2026-10-01T09:00:00Z', ...extra,
  }
}

const cards = [
  card(1, 'published', { publishedAt: '2026-09-20T12:00:00Z' }),
  card(2, 'visit_scheduled'),
  card(3, 'awaiting_visit'),
  card(4, 'draft', { capacity: null, hourlyPriceIqd: null, categoryName: null }),
  card(5, 'rejected', { rejectionReason: 'The room is much smaller than the photos show.' }),
]

// The card (article) with this title.
function cardFor(title) {
  return screen.getByRole('heading', { name: title }).closest('article')
}

describe('HostDashboardPage', () => {
  it.each([
    ['unverified', 'Verify my ID'],
    ['pending', 'View status'],
    ['rejected', 'See why and upload again'],
  ])('links a user whose ID is %s to the ID page', async (identityStatus, linkText) => {
    fakeApi({ 'get /auth/me': { user: { ...renter, identityStatus } }, 'get /spaces/mine': { items: [], total: 0 } })
    renderApp('/host')
    expect(await screen.findByRole('link', { name: linkText })).toHaveAttribute('href', '/host/verify-id')
  })

  it('shows no ID prompt once the ID is verified', async () => {
    fakeApi({ 'get /auth/me': { user: owner }, 'get /spaces/mine': { items: [], total: 0 } })
    renderApp('/host')
    await screen.findByText("You haven't listed a space yet")
    expect(screen.queryByRole('link', { name: /ID|status|upload/ })).not.toBeInTheDocument()
  })

  it('shows each space with its status, text and next actions', async () => {
    fakeApi({ 'get /auth/me': { user: owner }, 'get /spaces/mine': { items: cards, total: 5 } })
    renderApp('/host')
    await screen.findByRole('heading', { name: 'Space 1' })

    const published = within(cardFor('Space 1'))
    expect(published.getByText('Published')).toBeInTheDocument()
    expect(published.getByText('15,000 IQD')).toBeInTheDocument()
    expect(published.getByText(/Live since Sun 20 Sep 2026/)).toBeInTheDocument()
    expect(published.getByRole('link', { name: 'Availability' })).toHaveAttribute('href', '/host/spaces/1/availability')

    expect(within(cardFor('Space 3')).getByRole('link', { name: 'Book visit' })).toHaveAttribute('href', '/host/spaces/3/visit')
    expect(within(cardFor('Space 2')).getByRole('link', { name: 'View visit' })).toBeInTheDocument()

    const draft = within(cardFor('Space 4'))
    expect(draft.getByText('No price yet')).toBeInTheDocument()
    expect(draft.getByRole('link', { name: 'Continue editing' })).toHaveAttribute('href', '/host/spaces/4/edit')

    const rejected = within(cardFor('Space 5'))
    expect(rejected.getByText(/much smaller than the photos/)).toBeInTheDocument()
    expect(rejected.getByRole('link', { name: 'Fix and resubmit' })).toBeInTheDocument()
  })

  it('shows when a booked visit is', async () => {
    const booked = card(2, 'visit_scheduled', { visit: { startsAt: '2030-01-08T13:00:00.000Z', mode: 'video' } })
    fakeApi({ 'get /auth/me': { user: owner }, 'get /spaces/mine': { items: [booked], total: 1 } })
    renderApp('/host')
    expect(await screen.findByText('Visit Tue 8 Jan, 16:00 · Video call')).toBeInTheDocument()
  })

  it('asks for the user again, so a user whose first visit was approved becomes an owner in the navbar', async () => {
    let calls = 0
    fakeApi({
      // The app's first check still says "user"; the dashboard's own check says "owner".
      'get /auth/me': () => ({ user: calls++ === 0 ? { ...renter, identityStatus: 'verified' } : { ...owner, id: 1 } }),
      'get /spaces/mine': { items: [card(1, 'published', { publishedAt: '2026-09-20T12:00:00Z' })], total: 1 },
    })
    renderApp('/host')
    expect(await screen.findByRole('link', { name: 'Host dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'List your space' })).not.toBeInTheDocument()
  })

  it('pauses a live space and can turn it back on', async () => {
    fakeApi({
      'get /auth/me': { user: owner },
      'get /spaces/mine': { items: [cards[0]], total: 1 },
      'post /spaces/1/pause': { space: { ...cards[0], status: 'paused' } },
      'post /spaces/1/unpause': { space: { ...cards[0], status: 'published' } },
    })
    renderApp('/host')
    await userEvent.click(await screen.findByRole('button', { name: 'Pause' }))
    expect(apiCall).toHaveBeenCalledWith('post', '/spaces/1/pause')
    expect(await screen.findByText('Paused')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Turn on' }))
    expect(await screen.findByText('Published')).toBeInTheDocument()
  })

  it('deletes a draft only after confirming', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    fakeApi({ 'get /auth/me': { user: owner }, 'get /spaces/mine': { items: [cards[3]], total: 1 }, 'delete /spaces/4': { ok: true } })
    renderApp('/host')
    const deleteButton = await screen.findByRole('button', { name: 'Delete' })

    await userEvent.click(deleteButton) // "Cancel" in the confirm box
    expect(apiCall).not.toHaveBeenCalledWith('delete', '/spaces/4')

    await userEvent.click(deleteButton) // "OK"
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(apiCall).toHaveBeenCalledWith('delete', '/spaces/4')
    expect(await screen.findByText("You haven't listed a space yet")).toBeInTheDocument()
  })
})
