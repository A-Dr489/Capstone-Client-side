import { useRef, useState } from 'react'
import Map, { Marker, NavigationControl } from 'react-map-gl/mapbox'
import 'mapbox-gl/dist/mapbox-gl.css'
import Icon from '../display/Icon'
import './MapPicker.css'

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN
const SULAIMANI = { lat: 35.5613, lng: 45.4373 }

// A map where the owner places the building entrance (FR-07).
// Click the map to drop the pin, then drag it to fine-tune. "Use my current location" moves it to the phone's position.
//   <MapPicker lat={form.lat} lng={form.lng} onChange={(lat, lng) => ...} error={errors.location} />
// lat/lng are null until a pin has been placed.
// With `readOnly` it only shows the pin (the admin's view of a listing): no clicking, dragging or button.
export default function MapPicker({ lat, lng, onChange, error, readOnly }) {
  const mapRef = useRef(null)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const hasPin = lat !== null && lng !== null

  function goToMyLocation() {
    if (!navigator.geolocation) {
      setLocationError("Your browser can't share its location. Click the map instead.")
      return
    }
    setLocating(true)
    setLocationError('')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords
        onChange(round(latitude), round(longitude))
        mapRef.current?.flyTo({ center: [longitude, latitude], zoom: 17 })
        setLocating(false)
      },
      () => {
        setLocationError("We couldn't get your location. Check the browser's permission, or click the map instead.")
        setLocating(false)
      },
    )
  }

  if (!MAPBOX_TOKEN) {
    return (
      <div className="map-picker-missing" role="alert">
        The map can't load: <code>VITE_MAPBOX_TOKEN</code> is missing from <code>Client/.env</code>. Add it and
        restart <code>npm run dev</code>.
      </div>
    )
  }

  if (readOnly) {
    return (
      <div className="map-picker map-picker-small">
        <Map
          mapboxAccessToken={MAPBOX_TOKEN}
          initialViewState={{ latitude: lat, longitude: lng, zoom: 15 }}
          mapStyle="mapbox://styles/mapbox/streets-v12"
        >
          <NavigationControl position="bottom-right" showCompass={false} />
          <Marker latitude={lat} longitude={lng} anchor="bottom" color="#1f3864" />
        </Map>
      </div>
    )
  }

  return (
    <div className="field">
      <div className={error ? 'map-picker map-picker-error' : 'map-picker'}>
        <Map
          ref={mapRef}
          mapboxAccessToken={MAPBOX_TOKEN}
          initialViewState={{
            latitude: hasPin ? lat : SULAIMANI.lat,
            longitude: hasPin ? lng : SULAIMANI.lng,
            zoom: hasPin ? 16 : 13,
          }}
          mapStyle="mapbox://styles/mapbox/streets-v12"
          onClick={(event) => onChange(round(event.lngLat.lat), round(event.lngLat.lng))}
          cursor="crosshair"
        >
          <NavigationControl position="bottom-right" showCompass={false} />
          {hasPin && (
            <Marker
              latitude={lat}
              longitude={lng}
              anchor="bottom"
              draggable
              color="#1f3864"
              onDragEnd={(event) => onChange(round(event.lngLat.lat), round(event.lngLat.lng))}
            />
          )}
        </Map>
        <div className="map-picker-tip">
          {hasPin ? 'Drag the pin to the building entrance' : 'Click the map at the building entrance'}
        </div>
      </div>

      <button type="button" className="btn btn-secondary" onClick={goToMyLocation} disabled={locating} style={{ alignSelf: 'flex-start' }}>
        <Icon name="pin" size={18} />
        {locating ? 'Finding you…' : 'Use my current location'}
      </button>
      {locationError && <span className="field-error">{locationError}</span>}
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}

// 6 decimals ≈ 10 cm, plenty for an entrance and keeps the numbers short.
function round(value) {
  return Math.round(value * 1e6) / 1e6
}
