import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import FilterPanel from '../../components/ui/space/FilterPanel'
import Icon from '../../components/ui/display/Icon'
import Select from '../../components/ui/form/Select'
import SpaceCard from '../../components/ui/space/SpaceCard'
import SpaceMap from '../../components/ui/map/SpaceMap'
import Spinner from '../../components/ui/display/Spinner'
import './SearchPage.css'

// The cities a listing can be in, with their centres, for "Go to a city". The first is the default start.
const CITIES = [
  { name: 'Sulaimani', lat: 35.5613, lng: 45.4373 },
  { name: 'Erbil', lat: 36.1912, lng: 44.0092 },
  { name: 'Duhok', lat: 36.8669, lng: 42.9503 },
  { name: 'Baghdad', lat: 33.3152, lng: 44.3661 },
]
const PAGE_SIZE = 20
// How close the map starts for each search distance, so the whole circle roughly fits.
const ZOOM_FOR_RADIUS = { 2: 13, 5: 12, 10: 11, 25: 10 }
const SORT_OPTIONS = [
  { value: 'distance', label: 'Nearest first' },
  { value: 'price', label: 'Lowest price' },
  { value: 'rating', label: 'Highest rated' },
]
// URL keys sent to GET /search as they are (the time window is added only when complete).
const FILTER_KEYS = ['category', 'people', 'minPrice', 'maxPrice', 'amenities', 'minRating', 'sort']

// FR-09 / FR-10: the home page. A list of published spaces on the left and a map on the right.
// Everything about the search lives in the URL (?lat=…&lng=…&category=2&sort=price), so a search
// can be shared, survives a refresh, and the back button undoes a filter.
// On phones the list and the map are shown one at a time, with a button to switch.
export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [categories, setCategories] = useState([])
  const [amenities, setAmenities] = useState([])

  // The results of the current search. `key` says which search they belong to, so the page
  // knows it is still loading when the URL has changed but the answer hasn't arrived.
  const [results, setResults] = useState({ key: null, items: [], total: 0, page: 1, error: '' })
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState('')

  const [hoveredId, setHoveredId] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [mapCenter, setMapCenter] = useState(null) // where the person has moved the map, if they have
  const [showMap, setShowMap] = useState(false) // phones only
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')

  const values = Object.fromEntries(searchParams)
  const hasCenter = Boolean(values.lat && values.lng)
  const center = { lat: Number(values.lat), lng: Number(values.lng) }
  const radiusKm = values.radiusKm || '10'
  const queryKey = hasCenter ? JSON.stringify(searchQuery(values)) : null
  const loading = hasCenter && results.key !== queryKey

  // Categories and amenities for the filters (public lists from the backend).
  useEffect(() => {
    apiCall('get', '/categories').then((data) => setCategories(data.items)).catch(() => {})
    apiCall('get', '/amenities').then((data) => setAmenities(data.items)).catch(() => {})
  }, [])

  // No position in the URL yet: ask the browser where the person is, or start on Sulaimani.
  useEffect(() => {
    if (hasCenter) return
    function startAt(lat, lng) {
      setSearchParams(
        (params) => {
          params.set('lat', round(lat))
          params.set('lng', round(lng))
          return params
        },
        { replace: true }, // this isn't a step the back button should undo
      )
    }
    if (!navigator.geolocation) {
      startAt(CITIES[0].lat, CITIES[0].lng)
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => startAt(position.coords.latitude, position.coords.longitude),
      () => startAt(CITIES[0].lat, CITIES[0].lng),
      { timeout: 10000 },
    )
  }, [hasCenter, setSearchParams])

  // Run the search (first page) whenever the search in the URL changes.
  useEffect(() => {
    if (!queryKey) return
    let outdated = false // a newer search started before this answer arrived
    apiCall('get', '/search', null, { ...JSON.parse(queryKey), page: 1, limit: PAGE_SIZE })
      .then((data) => {
        if (!outdated) setResults({ key: queryKey, items: data.items, total: data.total, page: 1, error: '' })
      })
      .catch((err) => {
        // A 400 names the wrong filter in `fields` (e.g. an old date from a shared link): show that message.
        const message = Object.values(err.fields || {})[0] || err.message
        if (!outdated) setResults({ key: queryKey, items: [], total: 0, page: 1, error: message })
      })
    return () => {
      outdated = true
    }
  }, [queryKey])

  async function loadMore() {
    setLoadingMore(true)
    setMoreError('')
    try {
      const nextPage = results.page + 1
      const data = await apiCall('get', '/search', null, { ...JSON.parse(queryKey), page: nextPage, limit: PAGE_SIZE })
      setResults({ ...results, items: [...results.items, ...data.items], total: data.total, page: nextPage })
    } catch (err) {
      setMoreError(err.message)
    } finally {
      setLoadingMore(false)
    }
  }

  // Changes the URL; '' removes a key. Pushes a history entry, so "back" undoes it.
  function changeSearch(changes) {
    setSearchParams((params) => {
      for (const [key, value] of Object.entries(changes)) {
        if (value === '' || value === undefined) params.delete(key)
        else params.set(key, value)
      }
      return params
    })
    setSelectedId(null)
  }

  // Search around a new point; the map flies there.
  function searchAt(lat, lng) {
    changeSearch({ lat: round(lat), lng: round(lng) })
    setMapCenter(null)
    setLocationError('')
  }

  function searchThisArea() {
    searchAt(mapCenter.lat, mapCenter.lng)
  }

  function goToCity(name) {
    const city = CITIES.find((c) => c.name === name)
    searchAt(city.lat, city.lng)
  }

  // "My location": ask the browser again, also after the person has searched elsewhere.
  function goToMyLocation() {
    if (!navigator.geolocation) {
      setLocationError("Your browser can't share its location.")
      return
    }
    setLocating(true)
    setLocationError('')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false)
        searchAt(position.coords.latitude, position.coords.longitude)
      },
      () => {
        setLocating(false)
        setLocationError("We couldn't get your location. Check the browser's location permission.")
      },
      { timeout: 10000 },
    )
  }

  // A price tag was clicked: highlight its card and bring it into view.
  function selectFromMap(id) {
    setSelectedId(id)
    document.getElementById(`space-${id}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
  }

  // Show "Search this area" once the map has moved away from the searched point by a good part of the radius.
  const movedAway = hasCenter && mapCenter && distanceKm(center, mapCenter) > Number(radiusKm) * 0.2
  const selected = results.items.find((space) => space.id === selectedId)
  // The city shown in "Go to a city" while the search is exactly on its centre.
  const currentCity = CITIES.find((c) => round(c.lat) === values.lat && round(c.lng) === values.lng)

  if (!hasCenter) {
    return <Spinner text="Finding spaces near you…" />
  }

  return (
    <div className={showMap ? 'search-page search-show-map' : 'search-page'}>
      <div className="search-filters">
        <FilterPanel values={values} categories={categories} amenities={amenities} onChange={changeSearch} />
      </div>

      <div className="search-body">
        <section className="search-list" aria-label="Search results">
          <div className="search-list-head">
            <h1 className="search-count" aria-live="polite">
              {loading ? 'Searching…' : `${results.total} ${results.total === 1 ? 'space' : 'spaces'} within ${radiusKm} km`}
            </h1>
            <Select
              label="Sort by"
              name="sort"
              options={SORT_OPTIONS}
              value={values.sort || 'distance'}
              onChange={(e) => changeSearch({ sort: e.target.value === 'distance' ? '' : e.target.value })}
            />
          </div>

          <ErrorMessage message={loading ? '' : results.error} />

          {loading && results.key === null && <Spinner />}

          {!loading && !results.error && results.total === 0 && (
            <div className="card section" style={{ alignItems: 'flex-start' }}>
              <h2 className="section-title">No spaces match your search</h2>
              <p className="hint" style={{ fontSize: 15 }}>
                Try a larger distance in "More filters", fewer filters, or move the map and search that area.
              </p>
            </div>
          )}

          <div className={loading ? 'search-cards search-cards-loading' : 'search-cards'}>
            {results.items.map((space) => (
              <SpaceCard
                key={space.id}
                space={space}
                horizontal
                highlighted={space.id === hoveredId}
                selected={space.id === selectedId}
                onMouseEnter={() => setHoveredId(space.id)}
                onMouseLeave={() => setHoveredId(null)}
              />
            ))}
          </div>

          {!loading && results.items.length < results.total && (
            <div className="search-more">
              <p className="hint">
                Showing {results.items.length} of {results.total}
              </p>
              <Button variant="secondary" onClick={loadMore} loading={loadingMore}>
                Show more spaces
              </Button>
              <ErrorMessage message={moreError} />
            </div>
          )}
        </section>

        <section className="search-map" aria-label="Map">
          <SpaceMap
            center={center}
            zoom={ZOOM_FOR_RADIUS[radiusKm] || 11}
            spaces={results.items}
            activeId={hoveredId || selectedId}
            onSelect={selectFromMap}
            onHover={setHoveredId}
            onMoveEnd={setMapCenter}
          />
          <div className="search-map-tools">
            <select
              className="input search-city"
              aria-label="Go to a city"
              value={currentCity ? currentCity.name : ''}
              onChange={(e) => goToCity(e.target.value)}
            >
              <option value="" disabled>Go to a city</option>
              {CITIES.map((city) => (
                <option key={city.name} value={city.name}>{city.name}</option>
              ))}
            </select>
            <button type="button" className="btn btn-secondary btn-sm" onClick={goToMyLocation} disabled={locating}>
              <Icon name="pin" size={16} />
              {locating ? 'Finding you…' : 'My location'}
            </button>
            {movedAway && (
              <button type="button" className="btn btn-primary btn-sm" onClick={searchThisArea}>
                <Icon name="search" size={16} />
                Search this area
              </button>
            )}
            {locationError && <p className="search-map-error" role="alert">{locationError}</p>}
          </div>
          {/* Phones: the space whose tag was tapped, over the bottom of the map */}
          {showMap && selected && (
            <div className="search-map-card">
              <SpaceCard space={selected} horizontal />
            </div>
          )}
        </section>
      </div>

      <button type="button" className="btn btn-primary search-view-toggle" onClick={() => setShowMap(!showMap)}>
        <Icon name={showMap ? 'list' : 'map'} size={18} />
        {showMap ? 'Show list' : 'Show map'}
      </button>
    </div>
  )
}

// The URL values -> the query string for GET /search.
function searchQuery(values) {
  const query = { lat: values.lat, lng: values.lng, radiusKm: values.radiusKm || '10' }
  for (const key of FILTER_KEYS) {
    if (values[key]) query[key] = values[key]
  }
  // The time window only counts once all three parts are chosen.
  if (values.date && values.startTime && values.hours) {
    Object.assign(query, { date: values.date, startTime: values.startTime, hours: values.hours })
  }
  return query
}

// 4 decimals ≈ 10 m: precise enough for a search centre, and keeps the URL short.
function round(value) {
  return String(Math.round(value * 1e4) / 1e4)
}

// Rough distance in km between two points; only used to decide when to offer "Search this area".
function distanceKm(a, b) {
  const kmPerDegree = 111
  const dLat = (a.lat - b.lat) * kmPerDegree
  const dLng = (a.lng - b.lng) * kmPerDegree * Math.cos((a.lat * Math.PI) / 180)
  return Math.sqrt(dLat * dLat + dLng * dLng)
}
