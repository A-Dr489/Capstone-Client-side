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
    coverPhotoUrl: null, publishedAt: null, updatedAt: '2026-10-01T09:00:00Z', ...extra,
  }
}

const cards = [
  card(1, 'published', { publishedAt: '2026-09-20T12:00:00Z' }),
  card(2, 'paused', { publishedAt: '2026-09-21T12:00:00Z' }),
  card(4, 'draft', { capacity: null, hourlyPriceIqd: null, categoryName: null }),
]

// The card (article) with this title.
function cardFor(title) {
  return screen.getByRole('heading', { name: title }).closest('article')
}

describe('HostDashboardPage', () => {
  it('shows no ID prompt or visit actions (verification was removed)', async () => {
    fakeApi({ 'get /auth/me': { user: renter }, 'get /spaces/mine': { items: [cards[2]], total: 1 } })
    renderApp('/host')
    await screen.findByRole('heading', { name: 'Space 4' })
    expect(screen.getByText('A space goes live as soon as you publish it.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /ID|visit/i })).not.toBeInTheDocument()
  })

  it('shows each space with its status, text and next actions', async () => {
    fakeApi({ 'get /auth/me': { user: owner }, 'get /spaces/mine': { items: cards, total: 3 } })
    renderApp('/host')
    await screen.findByRole('heading', { name: 'Space 1' })

    const published = within(cardFor('Space 1'))
    expect(published.getByText('Published')).toBeInTheDocument()
    expect(published.getByText('15,000 IQD')).toBeInTheDocument()
    expect(published.getByText(/Live since Sun 20 Sep 2026/)).toBeInTheDocument()
    expect(published.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/host/spaces/1/edit')
    expect(published.getByRole('link', { name: 'Availability' })).toHaveAttribute('href', '/host/spaces/1/availability')
    expect(published.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    expect(published.getByRole('link', { name: 'View page' })).toHaveAttribute('href', '/spaces/1') // its public page

    expect(within(cardFor('Space 2')).getByRole('button', { name: 'Turn on' })).toBeInTheDocument()
    expect(within(cardFor('Space 2')).queryByRole('link', { name: 'View page' })).not.toBeInTheDocument() // paused: no public page

    const draft = within(cardFor('Space 4'))
    expect(draft.getByText('Draft')).toBeInTheDocument()
    expect(draft.getByText('No price yet')).toBeInTheDocument()
    expect(draft.getByText(/then publish it/)).toBeInTheDocument()
    expect(draft.getByRole('link', { name: 'Continue editing' })).toHaveAttribute('href', '/host/spaces/4/edit')
    expect(draft.getByRole('link', { name: 'Availability' })).toHaveAttribute('href', '/host/spaces/4/availability')
    expect(draft.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    expect(draft.queryByRole('link', { name: 'View page' })).not.toBeInTheDocument()
  })

  it('asks for the user again, so a user who published their first space becomes an owner in the navbar', async () => {
    let calls = 0
    fakeApi({
      // The app's first check still says "user"; the dashboard's own check says "owner".
      'get /auth/me': () => ({ user: calls++ === 0 ? renter : { ...owner, id: 1 } }),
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
    fakeApi({ 'get /auth/me': { user: owner }, 'get /spaces/mine': { items: [cards[2]], total: 1 }, 'delete /spaces/4': { ok: true } })
    renderApp('/host')
    const deleteButton = await screen.findByRole('button', { name: 'Delete' })

    await userEvent.click(deleteButton) // "Cancel" in the confirm box
    expect(apiCall).not.toHaveBeenCalledWith('delete', '/spaces/4')

    await userEvent.click(deleteButton) // "OK"
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(apiCall).toHaveBeenCalledWith('delete', '/spaces/4')
    expect(await screen.findByText("You haven't listed a space yet")).toBeInTheDocument()
  })

  it('keeps a space the backend is still deleting, marked "Being deleted", with no edit buttons', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    fakeApi({ 'get /auth/me': { user: owner }, 'get /spaces/mine': { items: [cards[2]], total: 1 }, 'delete /spaces/4': { ok: true, status: 'deleting' } })
    renderApp('/host')
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Being deleted')).toBeInTheDocument()
    expect(screen.getByText(/Will be deleted after its last booking/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Continue editing' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Its bookings' })).toHaveAttribute('href', '/bookings')
  })
})
