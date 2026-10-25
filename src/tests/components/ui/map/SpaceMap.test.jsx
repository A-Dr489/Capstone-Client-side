import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SpaceMap from '../../../../components/ui/map/SpaceMap'

// jsdom has no WebGL, so the map library is replaced: the map and markers just show their children.
vi.mock('react-map-gl/mapbox', () => ({
  default: ({ children }) => <div data-testid="map">{children}</div>,
  Marker: ({ children }) => <div>{children}</div>,
  NavigationControl: () => null,
}))

afterEach(() => {
  vi.unstubAllEnvs()
})

const spaces = [
  { id: 'a', title: 'Study room', hourlyPriceIqd: 8000, lat: 35.56, lng: 45.43 },
  { id: 'b', title: 'Event hall', hourlyPriceIqd: 120000, lat: 35.57, lng: 45.44 },
]

function renderMap(props) {
  return render(
    <SpaceMap center={{ lat: 35.56, lng: 45.43 }} zoom={11} spaces={spaces} activeId={null}
      onSelect={() => {}} onHover={() => {}} onMoveEnd={() => {}} {...props} />,
  )
}

describe('SpaceMap', () => {
  it('shows one price tag per space, the active one pressed', () => {
    vi.stubEnv('VITE_MAPBOX_TOKEN', 'test-token')
    renderMap({ activeId: 'b' })
    expect(screen.getByRole('button', { name: 'Study room, 8,000 IQD per hour' })).toHaveTextContent('8,000 IQD')
    expect(screen.getByRole('button', { name: 'Event hall, 120,000 IQD per hour' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Study room/ })).toHaveAttribute('aria-pressed', 'false')
  })

  it('reports clicks and hovers on a tag', async () => {
    vi.stubEnv('VITE_MAPBOX_TOKEN', 'test-token')
    const onSelect = vi.fn()
    const onHover = vi.fn()
    renderMap({ onSelect, onHover })
    const tag = screen.getByRole('button', { name: /Event hall/ })
    await userEvent.hover(tag)
    expect(onHover).toHaveBeenLastCalledWith('b')
    await userEvent.click(tag)
    expect(onSelect).toHaveBeenCalledWith('b')
    await userEvent.unhover(tag)
    expect(onHover).toHaveBeenLastCalledWith(null)
  })

  it('explains a missing Mapbox token instead of a blank map', () => {
    vi.stubEnv('VITE_MAPBOX_TOKEN', '')
    renderMap()
    expect(screen.getByRole('alert')).toHaveTextContent('VITE_MAPBOX_TOKEN')
    expect(screen.queryByTestId('map')).not.toBeInTheDocument()
  })
})
