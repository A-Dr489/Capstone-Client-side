import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { backendError, fakeApi, owner, renderApp, renter } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))
// The real map needs WebGL, which the test browser doesn't have. This stand-in has one button
// that places the pin, and shows the error the page passes to it.
vi.mock('../../../components/ui/map/MapPicker', () => ({
  default: ({ lat, onChange, error }) => (
    <div>
      <button type="button" onClick={() => onChange(35.5613, 45.4373)}>Place pin</button>
      {lat !== null && <span>Pin placed</span>}
      {error && <span>{error}</span>}
    </div>
  ),
}))

afterEach(() => vi.restoreAllMocks())

const categories = { items: [{ id: 1, name: 'Meeting room' }, { id: 2, name: 'Study room' }] }
const amenities = { items: [{ id: 1, name: 'Wi-Fi' }, { id: 2, name: 'Projector' }] }

// A draft with only a title, like a freshly created one.
const emptyDraft = {
  id: 7, ownerId: 2, status: 'draft', title: 'Rooftop hall', description: '', categoryId: null, capacity: null,
  areaM2: null, city: 'Sulaimani', lat: null, lng: null, landmark: '', addressText: '', amenityIds: [],
  extraFeatures: [], hourlyPriceIqd: null, securityDepositIqd: null, paymentTiming: 'start', houseRules: '',
  photos: [], publishedAt: null, createdAt: '2026-10-04T09:00:00Z', updatedAt: '2026-10-04T09:00:00Z',
}
// A draft with everything filled in except the declaration.
const fullDraft = {
  ...emptyDraft, categoryId: 2, capacity: 6, lat: 35.5613, lng: 45.4373, landmark: 'Family Mall', hourlyPriceIqd: 15000,
  photos: [
    { id: 11, url: '/p/11.jpg', position: 0 },
    { id: 12, url: '/p/12.jpg', position: 1 },
  ],
}

function spaceApi(space, user = owner, more = {}) {
  fakeApi({
    'get /auth/me': { user },
    'get /spaces/7/manage': { space },
    'get /categories': categories,
    'get /amenities': amenities,
    'patch /spaces/7': (data) => ({ space: { ...space, ...data } }),
    ...more,
  })
}

async function openForm() {
  renderApp('/host/spaces/7/edit')
  await screen.findByRole('heading', { level: 1 })
}

function callsTo(method, url) {
  return apiCall.mock.calls.filter(([m, u]) => m === method && u === url)
}

describe('SpaceFormPage', () => {
  it('fills the form with the saved space', async () => {
    spaceApi(fullDraft)
    await openForm()
    expect(screen.getByRole('heading', { level: 1, name: 'Rooftop hall' })).toBeInTheDocument()
    expect(screen.getByLabelText('Category')).toHaveValue('2')
    expect(screen.getByLabelText('Capacity (people)')).toHaveValue(6)
    expect(screen.getByLabelText('Nearby landmark')).toHaveValue('Family Mall')
    expect(screen.getByText('Pin placed')).toBeInTheDocument()
    expect(screen.getByText('Cover')).toBeInTheDocument()
  })

  it('saves a draft with numbers as numbers and empty fields as null', async () => {
    spaceApi(emptyDraft)
    await openForm()
    await userEvent.type(screen.getByLabelText('Capacity (people)'), '8')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Projector' }))
    await userEvent.type(screen.getByLabelText('Extra features'), 'Tea and water{Enter}')
    await userEvent.click(screen.getByRole('radio', { name: /At the end/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))

    const [[, , body]] = callsTo('patch', '/spaces/7')
    expect(body).toMatchObject({
      title: 'Rooftop hall',
      capacity: 8,
      areaM2: null,
      hourlyPriceIqd: null,
      amenityIds: [2],
      extraFeatures: ['Tea and water'],
      paymentTiming: 'end',
    })
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  })

  it('sends the "Approve each booking request" choice (off by default = instant booking)', async () => {
    spaceApi(emptyDraft)
    await openForm()
    const approval = screen.getByRole('checkbox', { name: /Approve each booking request/ })
    expect(approval).not.toBeChecked()
    await userEvent.click(approval)
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(callsTo('patch', '/spaces/7')[0][2]).toMatchObject({ requiresApproval: true })
  })

  it('removes an extra feature with its × button', async () => {
    spaceApi({ ...emptyDraft, extraFeatures: ['Printer'] })
    await openForm()
    await userEvent.click(screen.getByRole('button', { name: 'Remove Printer' }))
    expect(screen.queryByText('Printer')).not.toBeInTheDocument()
  })

  it('blocks a draft without a title or with a bad price', async () => {
    spaceApi(emptyDraft)
    await openForm()
    await userEvent.clear(screen.getByLabelText('Title'))
    await userEvent.type(screen.getByLabelText('Hourly price (IQD)'), '12.5')
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))

    expect(screen.getByText('Give your space a title.')).toBeInTheDocument()
    expect(screen.getByText('Enter the price as a whole number of IQD.')).toBeInTheDocument()
    expect(callsTo('patch', '/spaces/7')).toHaveLength(0)
  })

  it("can't publish without a pin, a photo and the declaration", async () => {
    spaceApi(emptyDraft)
    await openForm()
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    expect(screen.getByText('Put the pin on the building entrance.')).toBeInTheDocument()
    expect(screen.getByText('Add at least one photo.')).toBeInTheDocument()
    expect(screen.getByText('Tick this box to publish.')).toBeInTheDocument()
    expect(screen.getByText('Choose a category.')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Fill in the highlighted fields.')
    expect(callsTo('post', '/spaces/7/publish')).toHaveLength(0)
  })

  it('needs no ID: a renter with a confirmed email can publish, and nothing mentions an ID or a visit', async () => {
    spaceApi(fullDraft, renter)
    await openForm()
    expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled()
    expect(screen.queryByText(/\bID\b|verif|visit/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /ID/ })).not.toBeInTheDocument()
  })

  it('saves, publishes and goes to the host dashboard, which re-reads the user', async () => {
    let meCalls = 0
    spaceApi(fullDraft, renter, {
      'get /auth/me': () => ({ user: meCalls++ === 0 ? renter : { ...renter, role: 'owner' } }),
      'post /spaces/7/publish': { space: { ...fullDraft, status: 'published', publishedAt: '2026-10-19T09:00:00Z' } },
      'get /spaces/mine': { items: [], total: 0 }, // what the dashboard loads next
    })
    await openForm()
    await userEvent.click(screen.getByRole('checkbox', { name: /I confirm that I own this space/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    expect(callsTo('patch', '/spaces/7')).toHaveLength(1)
    expect(apiCall).toHaveBeenCalledWith('post', '/spaces/7/publish', { ownershipDeclared: true })
    expect(await screen.findByRole('heading', { level: 1, name: 'Your spaces' })).toBeInTheDocument()
    // the first publish made them an owner: the navbar now says "Host dashboard"
    expect(await screen.findByRole('link', { name: 'Host dashboard' })).toBeInTheDocument()
  })

  it('disables Publish while it is working, so the backend never gets two requests', async () => {
    let finish
    spaceApi(fullDraft, owner, {
      'post /spaces/7/publish': () => new Promise((resolve) => { finish = resolve }),
    })
    await openForm()
    await userEvent.click(screen.getByRole('checkbox', { name: /I confirm/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(await screen.findByRole('button', { name: 'Please wait…' })).toBeDisabled()
    expect(callsTo('post', '/spaces/7/publish')).toHaveLength(1)
    finish({ space: { ...fullDraft, status: 'published' } })
  })

  it("shows the backend's field errors when publishing fails", async () => {
    spaceApi(fullDraft, owner, {
      'post /spaces/7/publish': () => {
        throw backendError(400, 'Complete these items before publishing', { landmark: 'Add a landmark' })
      },
    })
    await openForm()
    await userEvent.click(screen.getByRole('checkbox', { name: /I confirm/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(await screen.findByText('Add a landmark')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Complete these items before publishing')
  })

  it('places the pin through the map', async () => {
    spaceApi(emptyDraft)
    await openForm()
    await userEvent.click(screen.getByRole('button', { name: 'Place pin' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    const [[, , body]] = callsTo('patch', '/spaces/7')
    expect(body).toMatchObject({ lat: 35.5613, lng: 45.4373 })
  })

  it('uploads new photos at once, as form data', async () => {
    spaceApi(emptyDraft, owner, { 'post /spaces/7/photos': { photos: [{ id: 20, url: '/p/20.jpg', position: 0 }] } })
    await openForm()
    const file = new File(['x'], 'room.jpg', { type: 'image/jpeg' })
    await userEvent.upload(screen.getByLabelText('Add photos'), file)

    const [[, , body]] = callsTo('post', '/spaces/7/photos')
    expect(body.getAll('photos')).toEqual([file])
    expect(await screen.findByRole('img', { name: 'Photo 1' })).toHaveAttribute('src', '/p/20.jpg')
  })

  it('refuses more than 10 photos in total', async () => {
    const nine = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, url: `/p/${i}.jpg`, position: i }))
    spaceApi({ ...emptyDraft, photos: nine })
    await openForm()
    const files = [new File(['x'], 'a.jpg', { type: 'image/jpeg' }), new File(['x'], 'b.jpg', { type: 'image/jpeg' })]
    await userEvent.upload(screen.getByLabelText('Add photos'), files)

    expect(screen.getByText(/at most 10 photos. You can add 1 more/)).toBeInTheDocument()
    expect(callsTo('post', '/spaces/7/photos')).toHaveLength(0)
  })

  it('makes a photo the cover by saving the new order', async () => {
    spaceApi(fullDraft, owner, {
      'put /spaces/7/photos/order': (data) => ({
        photos: data.photoIds.map((photoId, index) => ({ id: photoId, url: `/p/${photoId}.jpg`, position: index })),
      }),
    })
    await openForm()
    const secondPhoto = screen.getByRole('img', { name: 'Photo 2' }).closest('.photo-tile')
    await userEvent.click(within(secondPhoto).getByRole('button', { name: 'Make cover' }))

    expect(apiCall).toHaveBeenCalledWith('put', '/spaces/7/photos/order', { photoIds: [12, 11] })
    expect(await screen.findByRole('img', { name: 'Photo 1' })).toHaveAttribute('src', '/p/12.jpg')
  })

  it('deletes a photo after confirming', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    spaceApi(fullDraft, owner, { 'delete /spaces/7/photos/11': { photos: [{ id: 12, url: '/p/12.jpg', position: 0 }] } })
    await openForm()
    await userEvent.click(screen.getByRole('button', { name: 'Delete photo 1' }))
    expect(apiCall).toHaveBeenCalledWith('delete', '/spaces/7/photos/11')
    expect(await screen.findByRole('img', { name: 'Photo 1' })).toHaveAttribute('src', '/p/12.jpg')
  })

  it.each(['published', 'paused'])('a %s space only offers "Save changes" and stays live', async (status) => {
    spaceApi({ ...fullDraft, status, publishedAt: '2026-09-20T12:00:00Z' })
    await openForm()
    expect(screen.getByText('This space is live. Renters see your changes as soon as you save them.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /I confirm/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  })

  it("shows the backend's message when the space can't be opened", async () => {
    fakeApi({
      'get /auth/me': { user: owner },
      'get /spaces/7/manage': () => {
        throw backendError(404, 'Space not found.')
      },
      'get /categories': categories,
      'get /amenities': amenities,
    })
    renderApp('/host/spaces/7/edit')
    expect(await screen.findByRole('alert')).toHaveTextContent('Space not found.')
  })

  it('opens and saves a brand-new draft, where the backend sends null for everything not filled in', async () => {
    const newDraft = { ...emptyDraft, description: null, city: null, landmark: null, addressText: null, houseRules: null }
    spaceApi(newDraft)
    await openForm()
    expect(screen.getByLabelText('Nearby landmark')).toHaveValue('')
    expect(screen.getByLabelText('City')).toHaveValue('Sulaimani')

    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    const [[, , body]] = callsTo('patch', '/spaces/7')
    expect(body).toMatchObject({ city: 'Sulaimani', landmark: '', description: '', houseRules: '' }) // what is shown is what is saved
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
  })

  it('accepts a deposit of 0, and shows backend errors for fields the page did not check itself', async () => {
    spaceApi(fullDraft, owner, {
      'patch /spaces/7': () => {
        throw backendError(400, 'Please correct the highlighted fields', {
          houseRules: 'Use at most 3000 characters',
          lat: 'Latitude and longitude must be set together',
        })
      },
    })
    await openForm()
    await userEvent.type(screen.getByLabelText(/Security deposit/), '0')
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))

    expect(callsTo('patch', '/spaces/7')[0][2].securityDepositIqd).toBe(0)
    expect(await screen.findByText('Use at most 3000 characters')).toBeInTheDocument()
    expect(screen.getByText('Latitude and longitude must be set together')).toBeInTheDocument() // on the map
  })

  it('stops at 20 extra features', async () => {
    const twenty = Array.from({ length: 20 }, (_, i) => `Feature ${i + 1}`)
    spaceApi({ ...fullDraft, extraFeatures: twenty })
    await openForm()
    await userEvent.type(screen.getByLabelText('Extra features'), 'One more')
    await userEvent.click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByText('You can add at most 20 extra features.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove One more' })).not.toBeInTheDocument()
  })
})
