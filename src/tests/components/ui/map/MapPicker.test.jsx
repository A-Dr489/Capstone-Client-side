import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// jsdom has no WebGL, so the map library is replaced: a "click the map" button calls the map's
// onClick, and the pin is a button that calls onDragEnd (as if dragged).
vi.mock('react-map-gl/mapbox', () => ({
  default: ({ children, onClick }) => (
    <div data-testid="map">
      {onClick && <button type="button" onClick={() => onClick({ lngLat: { lat: 35.12345678, lng: 45.87654321 } })}>click the map</button>}
      {children}
    </div>
  ),
  Marker: ({ latitude, longitude, onDragEnd }) => (
    <button type="button" onClick={() => onDragEnd?.({ lngLat: { lat: 35.2, lng: 45.3 } })}>pin at {latitude}, {longitude}</button>
  ),
  NavigationControl: () => null,
}))

// MapPicker reads the token when its file loads, so set it before loading it.
vi.stubEnv('VITE_MAPBOX_TOKEN', 'test-token')
const { default: MapPicker } = await import('../../../../components/ui/map/MapPicker')

const realGeolocation = navigator.geolocation
afterEach(() => {
  Object.defineProperty(navigator, 'geolocation', { value: realGeolocation, configurable: true })
})
function fakeGeolocation(getCurrentPosition) {
  Object.defineProperty(navigator, 'geolocation', { value: getCurrentPosition && { getCurrentPosition }, configurable: true })
}

describe('MapPicker (FR-07: the building entrance)', () => {
  it('without a pin, a click on the map places it (6 decimals)', async () => {
    const onChange = vi.fn()
    render(<MapPicker lat={null} lng={null} onChange={onChange} />)
    expect(screen.getByText('Click the map at the building entrance')).toBeInTheDocument()
    expect(screen.queryByText(/pin at/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'click the map' }))
    expect(onChange).toHaveBeenCalledWith(35.123457, 45.876543)
  })

  it('with a pin, shows it and dragging it moves it', async () => {
    const onChange = vi.fn()
    render(<MapPicker lat={35.56} lng={45.43} onChange={onChange} error="Place the pin." />)
    expect(screen.getByText('Drag the pin to the building entrance')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'pin at 35.56, 45.43' }))
    expect(onChange).toHaveBeenCalledWith(35.2, 45.3)
    expect(screen.getByText('Place the pin.')).toBeInTheDocument()
  })

  it('"Use my current location" moves the pin to the phone\'s position', async () => {
    fakeGeolocation((ok) => ok({ coords: { latitude: 35.5555555, longitude: 45.4444444 } }))
    const onChange = vi.fn()
    render(<MapPicker lat={null} lng={null} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button', { name: 'Use my current location' }))
    expect(onChange).toHaveBeenCalledWith(35.555556, 45.444444)
    expect(screen.getByRole('button', { name: 'Use my current location' })).toBeEnabled()
  })

  it('explains when the location is refused, or the browser has none', async () => {
    fakeGeolocation((ok, fail) => fail(new Error('denied')))
    const { unmount } = render(<MapPicker lat={null} lng={null} onChange={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Use my current location' }))
    expect(screen.getByText(/We couldn't get your location/)).toBeInTheDocument()
    unmount()

    fakeGeolocation(null)
    render(<MapPicker lat={null} lng={null} onChange={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Use my current location' }))
    expect(screen.getByText("Your browser can't share its location. Click the map instead.")).toBeInTheDocument()
  })

  it('read only: just the pin, nothing to click', () => {
    render(<MapPicker lat={35.56} lng={45.43} readOnly />)
    expect(screen.getByText('pin at 35.56, 45.43')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'click the map' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Use my current location' })).not.toBeInTheDocument()
  })
})
