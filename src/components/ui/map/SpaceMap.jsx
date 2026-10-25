import { useEffect, useRef } from 'react'
import Map, { Marker, NavigationControl } from 'react-map-gl/mapbox'
import 'mapbox-gl/dist/mapbox-gl.css'
import { formatPrice } from '../../../utils/format'
import './SpaceMap.css'

// The search map (FR-09): one price tag per space.
//   <SpaceMap center={{ lat, lng }} zoom={11} spaces={items} activeId={id}
//             onSelect={(id) => …} onHover={(id or null) => …} onMoveEnd={({ lat, lng }) => …} />
// - activeId: the tag drawn in navy (the hovered card or the chosen tag)
// - onMoveEnd: called with the map's new centre after the person drags or zooms it
// When `center` or `zoom` change from outside (a new search area, a different distance), the map moves there.
export default function SpaceMap({ center, zoom, spaces, activeId, onSelect, onHover, onMoveEnd }) {
  const mapRef = useRef(null)
  const token = import.meta.env.VITE_MAPBOX_TOKEN

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const now = map.getCenter()
    // Already there (e.g. after "Search this area"): don't move the map under the person's hand.
    if (Math.abs(now.lat - center.lat) < 0.0005 && Math.abs(now.lng - center.lng) < 0.0005) return
    map.flyTo({ center: [center.lng, center.lat], duration: 1500 })
  }, [center.lat, center.lng])

  useEffect(() => {
    mapRef.current?.zoomTo(zoom)
  }, [zoom])

  // Mapbox measures its box only once. When the box changes size later (on phones the map starts
  // hidden behind "Show map"; on desktop "More filters" makes it shorter), it would draw only part of
  // the map and put the tags in the wrong place. So it redraws whenever its box changes size.
  function redrawWhenResized(event) {
    const map = event.target
    const observer = new ResizeObserver(() => map.resize())
    observer.observe(map.getContainer())
    map.once('remove', () => observer.disconnect())
  }

  if (!token) {
    return (
      <div className="space-map-missing" role="alert">
        The map can't load: <code>VITE_MAPBOX_TOKEN</code> is missing from <code>Client/.env</code>.
      </div>
    )
  }

  return (
    <Map
      ref={mapRef}
      mapboxAccessToken={token}
      initialViewState={{ latitude: center.lat, longitude: center.lng, zoom }}
      mapStyle="mapbox://styles/mapbox/streets-v12"
      onLoad={redrawWhenResized}
      onMoveEnd={(event) => onMoveEnd({ lat: event.viewState.latitude, lng: event.viewState.longitude })}
    >
      <NavigationControl position="bottom-right" showCompass={false} />

      {/* "You searched here" */}
      <Marker latitude={center.lat} longitude={center.lng}>
        <span className="space-map-centre" aria-hidden="true" />
      </Marker>

      {spaces.map((space) => {
        const active = space.id === activeId
        return (
          <Marker key={space.id} latitude={space.lat} longitude={space.lng} anchor="bottom" style={{ zIndex: active ? 2 : 1 }}>
            <button
              type="button"
              className={active ? 'price-tag price-tag-active' : 'price-tag'}
              aria-label={`${space.title}, ${formatPrice(space.hourlyPriceIqd)} per hour`}
              aria-pressed={active}
              onClick={() => onSelect(space.id)}
              onMouseEnter={() => onHover(space.id)}
              onMouseLeave={() => onHover(null)}
            >
              {formatPrice(space.hourlyPriceIqd)}
            </button>
          </Marker>
        )
      })}
    </Map>
  )
}
