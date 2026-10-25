import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import apiCall from '../../../utils/apiCall'
import { backendError, fakeApi, renderApp } from '../../testUtils'

vi.mock('../../../utils/apiCall', () => ({ default: vi.fn() }))
// jsdom can't draw a map. This stand-in shows one button per price tag, plus a button
// that "drags" the map 5 km north.
vi.mock('../../../components/ui/map/SpaceMap', () => ({
  default: ({ center, spaces, activeId, onSelect, onMoveEnd }) => (
    <div>
      <p>Map at {center.lat}, {center.lng}</p>
      {spaces.map((space) => (
        <button key={space.id} type="button" aria-pressed={space.id === activeId} onClick={() => onSelect(space.id)}>
          Tag {space.title}
        </button>
      ))}
      <button type="button" onClick={() => onMoveEnd({ lat: center.lat + 0.045, lng: center.lng })}>Drag map</button>
    </div>
  ),
}))

afterEach(() => {
  vi.unstubAllGlobals()
})

const categories = { items: [{ id: 1, name: 'Meeting room' }, { id: 2, name: 'Study room' }] }
const amenities = { items: [{ id: 1, name: 'Wi-Fi' }, { id: 3, name: 'Whiteboard' }] }

function makeSpace(n, extra) {
  return {
    id: `s${n}`,
    title: `Room ${n}`,
    categoryName: 'Study room',
    capacity: 4,
    city: 'Sulaimani',
    hourlyPriceIqd: 10000,
    avgRating: null,
    reviewCount: 0,
    coverPhotoUrl: null,
    lat: 35.56,
    lng: 45.43,
    distanceKm: n / 10,
    ...extra,
  }
}

// The fake backend for this page; `search` answers GET /search (given the query).
function answer(search) {
  fakeApi({ 'get /categories': categories, 'get /amenities': amenities, 'get /search': (data, query) => search(query) })
}

// The query string of the n-th GET /search call (the last one by default).
function searchQuery(n = -1) {
  const calls = apiCall.mock.calls.filter(([method, url]) => method === 'get' && url === '/search')
  return calls.at(n)[3]
}

describe('SearchPage', () => {
  it('starts on Sulaimani when the browser has no location, and lists the results', async () => {
    answer(() => ({ items: [makeSpace(1, { avgRating: 4.5, reviewCount: 2 }), makeSpace(2)], total: 2 }))
    renderApp('/')

    expect(await screen.findByRole('heading', { name: '2 spaces within 10 km' })).toBeInTheDocument()
    expect(searchQuery()).toEqual({ lat: '35.5613', lng: '45.4373', radiusKm: '10', page: 1, limit: 20 })
    const card = screen.getByRole('link', { name: /Room 1/ })
    expect(card).toHaveAttribute('href', '/spaces/s1')
    expect(within(card).getByRole('img', { name: 'Rated 4.5 out of 5 from 2 reviews' })).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /Room 2/ })).getByText('New')).toBeInTheDocument()
    expect(within(card).getByText('10,000 IQD')).toBeInTheDocument()
    expect(within(card).getByText('0.1 km away')).toBeInTheDocument()
  })

  it("starts at the browser's location when the person allows it", async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: { getCurrentPosition: (ok) => ok({ coords: { latitude: 36.191234, longitude: 44.009256 } }) },
    })
    answer(() => ({ items: [], total: 0 }))
    renderApp('/')
    await screen.findByRole('heading', { name: '0 spaces within 10 km' })
    expect(searchQuery()).toMatchObject({ lat: '36.1912', lng: '44.0093' })
  })

  it('sends the filters in the URL to the search, and only a complete time window', async () => {
    answer(() => ({ items: [], total: 0 }))
    renderApp('/?lat=35.5&lng=45.4&category=2&people=4&minRating=4&amenities=1,3&sort=price&date=2030-01-01&startTime=17:00')

    await screen.findByRole('heading', { name: '0 spaces within 10 km' })
    // date + start time without hours: no window yet, and a hint says what is missing
    expect(searchQuery()).toEqual({
      lat: '35.5', lng: '45.4', radiusKm: '10', category: '2', people: '4', minRating: '4', amenities: '1,3', sort: 'price', page: 1, limit: 20,
    })
    expect(screen.getByText(/Choose a date, a start time and how long/)).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('For'), '2')
    await waitFor(() => expect(searchQuery()).toMatchObject({ date: '2030-01-01', startTime: '17:00', hours: '2' }))
    expect(screen.queryByText(/Choose a date, a start time and how long/)).not.toBeInTheDocument()
  })

  it('changing a filter or the sort runs a new search', async () => {
    answer(() => ({ items: [makeSpace(1)], total: 1 }))
    renderApp('/?lat=35.5&lng=45.4')
    await screen.findByRole('heading', { name: '1 space within 10 km' })

    await userEvent.selectOptions(await screen.findByLabelText('Category'), 'Study room')
    await waitFor(() => expect(searchQuery()).toMatchObject({ category: '2' }))

    await userEvent.selectOptions(screen.getByLabelText('Sort by'), 'rating')
    await waitFor(() => expect(searchQuery()).toMatchObject({ category: '2', sort: 'rating' }))
  })

  it('applies the "More filters" panel with its button, and checks the price range', async () => {
    answer(() => ({ items: [], total: 0 }))
    renderApp('/?lat=35.5&lng=45.4')
    await screen.findByRole('heading', { name: '0 spaces within 10 km' })
    const searchesBefore = apiCall.mock.calls.length

    await userEvent.click(screen.getByRole('button', { name: 'More filters' }))
    const panel = screen.getByRole('form', { name: 'More filters' })
    await userEvent.selectOptions(within(panel).getByLabelText('Distance'), '25')
    await userEvent.type(within(panel).getByLabelText('Lowest price (IQD / hour)'), '20000')
    await userEvent.type(within(panel).getByLabelText('Highest price (IQD / hour)'), '10000')
    await userEvent.click(within(panel).getByLabelText('Whiteboard'))
    expect(apiCall.mock.calls.length).toBe(searchesBefore) // nothing searched while typing

    await userEvent.click(within(panel).getByRole('button', { name: 'Apply filters' }))
    expect(within(panel).getByText('The lowest price must not be higher than the highest.')).toBeInTheDocument()

    await userEvent.clear(within(panel).getByLabelText('Highest price (IQD / hour)'))
    await userEvent.type(within(panel).getByLabelText('Highest price (IQD / hour)'), '50000')
    await userEvent.click(within(panel).getByRole('button', { name: 'Apply filters' }))

    await waitFor(() =>
      expect(searchQuery()).toMatchObject({ radiusKm: '25', minPrice: '20000', maxPrice: '50000', amenities: '3' }),
    )
    expect(screen.queryByRole('form', { name: 'More filters' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'More filters (4)' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    await waitFor(() => expect(searchQuery()).toEqual({ lat: '35.5', lng: '45.4', radiusKm: '10', page: 1, limit: 20 }))
  })

  it('"Show more spaces" adds the next 20 results', async () => {
    const all = Array.from({ length: 25 }, (_, i) => makeSpace(i + 1))
    answer((query) => ({ items: all.slice((query.page - 1) * 20, query.page * 20), total: 25 }))
    renderApp('/?lat=35.5&lng=45.4')

    await screen.findByText('Showing 20 of 25')
    expect(screen.queryByRole('link', { name: /Room 21/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Show more spaces' }))

    expect(await screen.findByRole('link', { name: /Room 25/ })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Room \d+/ })).toHaveLength(25)
    expect(searchQuery()).toMatchObject({ page: 2, limit: 20 })
    expect(screen.queryByRole('button', { name: 'Show more spaces' })).not.toBeInTheDocument()
  })

  it('clicking a price tag marks its card as selected', async () => {
    answer(() => ({ items: [makeSpace(1), makeSpace(2)], total: 2 }))
    renderApp('/?lat=35.5&lng=45.4')
    await userEvent.click(await screen.findByRole('button', { name: 'Tag Room 2' }))
    expect(screen.getByRole('link', { name: /Room 2/ })).toHaveClass('space-card-selected')
    expect(screen.getByRole('link', { name: /Room 1/ })).not.toHaveClass('space-card-selected')
    expect(screen.getByRole('button', { name: 'Tag Room 2' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('hovering a card highlights its price tag', async () => {
    answer(() => ({ items: [makeSpace(1), makeSpace(2)], total: 2 }))
    renderApp('/?lat=35.5&lng=45.4')
    await userEvent.hover(await screen.findByRole('link', { name: /Room 1/ }))
    expect(screen.getByRole('button', { name: 'Tag Room 1' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('link', { name: /Room 1/ })).toHaveClass('space-card-highlighted')
    expect(screen.getByRole('link', { name: /Room 1/ })).not.toHaveClass('space-card-selected')
  })

  it('"Go to a city" searches around that city', async () => {
    answer(() => ({ items: [], total: 0 }))
    renderApp('/')
    const picker = await screen.findByRole('combobox', { name: 'Go to a city' })
    expect(picker).toHaveValue('Sulaimani') // the default start
    await userEvent.selectOptions(picker, 'Erbil')
    await waitFor(() => expect(searchQuery()).toMatchObject({ lat: '36.1912', lng: '44.0092' }))
    expect(picker).toHaveValue('Erbil')
  })

  it('"My location" goes back to where the person is, or explains why it cannot', async () => {
    let allowed = false
    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: {
        getCurrentPosition: (ok, refuse) => (allowed ? ok({ coords: { latitude: 35.6, longitude: 45.5 } }) : refuse()),
      },
    })
    answer(() => ({ items: [], total: 0 }))
    renderApp('/?lat=33.3&lng=44.3')
    await screen.findByRole('heading', { name: '0 spaces within 10 km' })

    await userEvent.click(screen.getByRole('button', { name: 'My location' }))
    expect(screen.getByRole('alert')).toHaveTextContent("We couldn't get your location")

    allowed = true
    await userEvent.click(screen.getByRole('button', { name: 'My location' }))
    await waitFor(() => expect(searchQuery()).toMatchObject({ lat: '35.6', lng: '45.5' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Go to a city' })).toHaveValue('')
  })

  it('offers "Search this area" after the map moves, and searches around the new centre', async () => {
    answer(() => ({ items: [], total: 0 }))
    renderApp('/?lat=35.5&lng=45.4')
    await screen.findByRole('heading', { name: '0 spaces within 10 km' })
    expect(screen.queryByRole('button', { name: 'Search this area' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Drag map' }))
    await userEvent.click(screen.getByRole('button', { name: 'Search this area' }))
    await waitFor(() => expect(searchQuery()).toMatchObject({ lat: '35.545', lng: '45.4' }))
    expect(screen.queryByRole('button', { name: 'Search this area' })).not.toBeInTheDocument()
  })

  it('explains when nothing matches, and shows a backend error', async () => {
    answer(() => ({ items: [], total: 0 }))
    renderApp('/?lat=35.5&lng=45.4')
    expect(await screen.findByRole('heading', { name: 'No spaces match your search' })).toBeInTheDocument()

    answer(() => {
      throw backendError(400, 'A map position is required')
    })
    renderApp('/?lat=35.5&lng=45.4&people=2')
    expect(await screen.findByRole('alert')).toHaveTextContent('A map position is required')
  })

  it('shows which filter the backend refused (e.g. an old date in a shared link)', async () => {
    answer(() => {
      throw backendError(400, 'Please correct the highlighted fields', { date: 'Use today or a later date' })
    })
    renderApp('/?lat=35.5&lng=45.4&date=2020-01-01&startTime=17:00&hours=2')
    expect(await screen.findByRole('alert')).toHaveTextContent('Use today or a later date')
  })

  it('lets the date go at most 34 days ahead, like the backend', async () => {
    answer(() => ({ items: [], total: 0 }))
    renderApp('/?lat=35.5&lng=45.4')
    const date = await screen.findByLabelText('Date')
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Baghdad' }).format(new Date())
    const last = new Date(Date.parse(`${today}T00:00:00Z`) + 34 * 86400000).toISOString().slice(0, 10)
    expect(date).toHaveAttribute('min', today)
    expect(date).toHaveAttribute('max', last)
  })

  it('switches between the list and the map on phones', async () => {
    answer(() => ({ items: [makeSpace(1)], total: 1 }))
    renderApp('/?lat=35.5&lng=45.4')
    await userEvent.click(await screen.findByRole('button', { name: 'Show map' }))
    // the tapped space appears over the map
    await userEvent.click(screen.getByRole('button', { name: 'Tag Room 1' }))
    expect(screen.getAllByRole('link', { name: /Room 1/ })).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Show list' })).toBeInTheDocument()
  })
})
