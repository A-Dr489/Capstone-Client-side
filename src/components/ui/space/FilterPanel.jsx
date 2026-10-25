import { useState } from 'react'
import { START_OPTIONS } from '../../../utils/time'
import { MAX_DAYS_AHEAD, addDays, sulaimaniDate } from '../../../utils/format'
import Button from '../form/Button'
import Checkbox from '../form/Checkbox'
import Icon from '../display/Icon'
import Input from '../form/Input'
import Select from '../form/Select'
import './FilterPanel.css'

const RADIUS_OPTIONS = [2, 5, 10, 25]
const PEOPLE_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 50, 100].map((n) => ({ value: n, label: `${n}+` }))
const HOURS_OPTIONS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: i === 0 ? '1 hour' : `${i + 1} hours` }))
const RATING_OPTIONS = [
  { value: '3', label: '3 stars or more' },
  { value: '4', label: '4 stars or more' },
  { value: '4.5', label: '4.5 stars or more' },
]

// Every filter key this panel can set. "Clear all" empties them.
const ALL_KEYS = ['category', 'people', 'date', 'startTime', 'hours', 'radiusKm', 'minPrice', 'maxPrice', 'minRating', 'amenities']

// The search filters (FR-10). The values live in the page's URL, so this panel only shows them
// and reports changes:
//   <FilterPanel values={{ category: '2', people: '4', … }} categories={[…]} amenities={[…]}
//                onChange={(changes) => …} />
// `changes` is an object of URL keys to new values; '' means "remove this filter".
// The main filters apply at once. The rest are in "More filters" and apply with its button,
// so the search doesn't run on every key press while a price is typed.
export default function FilterPanel({ values, categories, amenities, onChange }) {
  const [draft, setDraft] = useState(null) // the "More filters" form while it is open, else null
  const [priceError, setPriceError] = useState('')

  const windowParts = [values.date, values.startTime, values.hours].filter(Boolean).length
  const moreCount =
    (values.radiusKm && values.radiusKm !== '10' ? 1 : 0) +
    (values.minPrice ? 1 : 0) +
    (values.maxPrice ? 1 : 0) +
    (values.minRating ? 1 : 0) +
    (values.amenities ? values.amenities.split(',').length : 0)
  const anyFilter = ALL_KEYS.some((key) => values[key])

  function openMore() {
    if (draft) {
      setDraft(null)
      return
    }
    setPriceError('')
    setDraft({
      radiusKm: values.radiusKm || '10',
      minPrice: values.minPrice || '',
      maxPrice: values.maxPrice || '',
      minRating: values.minRating || '',
      amenities: values.amenities ? values.amenities.split(',') : [],
    })
  }

  function toggleAmenity(id) {
    const list = draft.amenities.includes(id) ? draft.amenities.filter((a) => a !== id) : [...draft.amenities, id]
    setDraft({ ...draft, amenities: list })
  }

  function applyMore(event) {
    event.preventDefault()
    if (draft.minPrice && draft.maxPrice && Number(draft.minPrice) > Number(draft.maxPrice)) {
      setPriceError('The lowest price must not be higher than the highest.')
      return
    }
    onChange({
      radiusKm: draft.radiusKm === '10' ? '' : draft.radiusKm,
      minPrice: draft.minPrice,
      maxPrice: draft.maxPrice,
      minRating: draft.minRating,
      amenities: draft.amenities.join(','),
    })
    setDraft(null)
  }

  function clearAll() {
    onChange(Object.fromEntries(ALL_KEYS.map((key) => [key, ''])))
    setDraft(null)
  }

  return (
    <div className="filter-panel">
      <div className="filter-bar">
        <Select
          label="Category"
          name="category"
          placeholder="Any category"
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
          value={values.category || ''}
          onChange={(e) => onChange({ category: e.target.value })}
        />
        <Select
          label="People"
          name="people"
          placeholder="Any"
          options={PEOPLE_OPTIONS}
          value={values.people || ''}
          onChange={(e) => onChange({ people: e.target.value })}
        />
        <Input
          label="Date"
          name="date"
          type="date"
          min={sulaimaniDate()}
          max={addDays(sulaimaniDate(), MAX_DAYS_AHEAD)}
          value={values.date || ''}
          onChange={(e) => onChange({ date: e.target.value })}
        />
        <Select
          label="From"
          name="startTime"
          placeholder="Any time"
          options={START_OPTIONS}
          value={values.startTime || ''}
          onChange={(e) => onChange({ startTime: e.target.value })}
        />
        <Select
          label="For"
          name="hours"
          placeholder="Any length"
          options={HOURS_OPTIONS}
          value={values.hours || ''}
          onChange={(e) => onChange({ hours: e.target.value })}
        />
        <div className="filter-bar-buttons">
          <button type="button" className="btn btn-secondary" aria-expanded={Boolean(draft)} onClick={openMore}>
            <Icon name="sliders" size={18} />
            More filters{moreCount > 0 && ` (${moreCount})`}
          </button>
          {anyFilter && (
            <button type="button" className="btn btn-ghost" onClick={clearAll}>
              Clear all
            </button>
          )}
        </div>
      </div>

      {windowParts > 0 && windowParts < 3 && (
        <p className="hint">Choose a date, a start time and how long, to see only the spaces that are free then.</p>
      )}

      {draft && (
        <form className="card filter-more" onSubmit={applyMore} aria-label="More filters">
          <div className="filter-more-grid">
            <Select
              label="Distance"
              name="radiusKm"
              options={RADIUS_OPTIONS.map((km) => ({ value: String(km), label: `Within ${km} km` }))}
              value={draft.radiusKm}
              onChange={(e) => setDraft({ ...draft, radiusKm: e.target.value })}
            />
            <Input
              label="Lowest price (IQD / hour)"
              name="minPrice"
              type="number"
              min="0"
              step="1000"
              value={draft.minPrice}
              onChange={(e) => setDraft({ ...draft, minPrice: e.target.value })}
              error={priceError}
            />
            <Input
              label="Highest price (IQD / hour)"
              name="maxPrice"
              type="number"
              min="0"
              step="1000"
              value={draft.maxPrice}
              onChange={(e) => setDraft({ ...draft, maxPrice: e.target.value })}
            />
            <Select
              label="Rating"
              name="minRating"
              placeholder="Any rating"
              options={RATING_OPTIONS}
              value={draft.minRating}
              onChange={(e) => setDraft({ ...draft, minRating: e.target.value })}
            />
          </div>

          <fieldset className="filter-amenities">
            <legend className="label">Amenities</legend>
            {amenities.map((amenity) => (
              <Checkbox
                key={amenity.id}
                checked={draft.amenities.includes(String(amenity.id))}
                onChange={() => toggleAmenity(String(amenity.id))}
              >
                {amenity.name}
              </Checkbox>
            ))}
          </fieldset>

          <div className="filter-more-actions">
            <Button variant="secondary" onClick={() => setDraft(null)}>Cancel</Button>
            <Button type="submit">Apply filters</Button>
          </div>
        </form>
      )}
    </div>
  )
}
