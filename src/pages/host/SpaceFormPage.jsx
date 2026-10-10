import { useContext, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import assetUrl from '../../utils/assetUrl'
import { formatDate, formatTime } from '../../utils/format'
import { imageFileError } from '../../utils/validation'
import Button from '../../components/ui/Button'
import Checkbox from '../../components/ui/Checkbox'
import ErrorMessage from '../../components/ui/ErrorMessage'
import Icon from '../../components/ui/Icon'
import Input from '../../components/ui/Input'
import MapPicker from '../../components/ui/MapPicker'
import Select from '../../components/ui/Select'
import Spinner from '../../components/ui/Spinner'
import StatusBadge from '../../components/ui/StatusBadge'
import TextArea from '../../components/ui/TextArea'
import './SpaceFormPage.css'

const CITIES = ['Sulaimani', 'Erbil', 'Duhok', 'Baghdad']
const MAX_PHOTOS = 10
const sections = [
  ['basics', '1. Basics'],
  ['location', '2. Location'],
  ['amenities', '3. Amenities'],
  ['price', '4. Price and rules'],
  ['photos', '5. Photos'],
  ['submit', '6. Submit'],
]

const MAX_EXTRA_FEATURES = 20 // the backend's limits
const MAX_EXTRA_FEATURE_LENGTH = 80

// The API's space -> the form's values. Inputs hold strings; empty means "not set".
// The API sends null for anything not filled in yet (a new draft has only a title).
function toForm(space) {
  const text = (value) => (value === null || value === undefined ? '' : String(value))
  return {
    title: text(space.title),
    description: text(space.description),
    categoryId: text(space.categoryId),
    capacity: text(space.capacity),
    areaM2: text(space.areaM2),
    city: space.city || CITIES[0], // the select always shows a city, so save the one it shows
    lat: space.lat,
    lng: space.lng,
    landmark: text(space.landmark),
    addressText: text(space.addressText),
    amenityIds: space.amenityIds || [],
    extraFeatures: space.extraFeatures || [],
    hourlyPriceIqd: text(space.hourlyPriceIqd),
    securityDepositIqd: text(space.securityDepositIqd),
    paymentTiming: space.paymentTiming || 'start',
    houseRules: text(space.houseRules),
  }
}

// The form's values -> the body of PATCH /spaces/:id. Empty number fields become null.
function toPayload(form) {
  const number = (value) => (value === '' ? null : Number(value))
  return {
    ...form,
    title: form.title.trim(),
    landmark: form.landmark.trim(),
    categoryId: number(form.categoryId),
    capacity: number(form.capacity),
    areaM2: number(form.areaM2),
    hourlyPriceIqd: number(form.hourlyPriceIqd),
    securityDepositIqd: number(form.securityDepositIqd),
  }
}

// Number fields must be whole numbers of at least `min` when filled in.
function wholeNumberError(value, message, min = 1) {
  if (value === '') return ''
  return Number.isInteger(Number(value)) && Number(value) >= min ? '' : message
}

// FR-05, FR-06, FR-07: edit a listing. One page with sections (not a wizard) to keep it simple.
// "Save draft" saves everything; "Submit for verification" saves, checks, then submits.
export default function SpaceFormPage() {
  const { id } = useParams()
  const { user, setUser } = useContext(AuthContext)
  const navigate = useNavigate()

  const [space, setSpace] = useState(null)
  const [form, setForm] = useState(null)
  const [categories, setCategories] = useState([])
  const [amenities, setAmenities] = useState([])
  const [loadError, setLoadError] = useState('')

  const [extraInput, setExtraInput] = useState('')
  const [declared, setDeclared] = useState(false)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [savedMessage, setSavedMessage] = useState('')
  const [saving, setSaving] = useState('') // '' | 'draft' | 'submit'

  const [photos, setPhotos] = useState([])
  const [photoError, setPhotoError] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)

  useEffect(() => {
    Promise.all([
      apiCall('get', `/spaces/${id}/manage`), 
      apiCall('get', '/categories'), 
      apiCall('get', '/amenities')
    ]).then(([spaceData, categoryData, amenityData]) => {
        setSpace(spaceData.space)
        setForm(toForm(spaceData.space))
        setPhotos([...spaceData.space.photos].sort((a, b) => a.position - b.position))
        setCategories(categoryData.items)
        setAmenities(amenityData.items)
      })
      .catch((err) => setLoadError(err.message))

    // The ID may have been approved since this tab loaded the user; Submit depends on it.
    apiCall('get', '/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => {})
  }, [id, setUser])

  if (loadError) {
    return (
      <div className="page page-narrow">
        <Link to="/host" className="back-link">← Your spaces</Link>
        <ErrorMessage message={loadError} />
      </div>
    )
  }
  if (!form) return <Spinner />

  const canSubmit = space.status === 'draft' || space.status === 'rejected'
  const idVerified = user.identityStatus === 'verified'

  function setField(name, value) {
    setForm({ ...form, [name]: value })
  }
  function handleChange(event) {
    setField(event.target.name, event.target.value)
  }

  function toggleAmenity(amenityId) {
    const ids = form.amenityIds.includes(amenityId)
      ? form.amenityIds.filter((a) => a !== amenityId)
      : [...form.amenityIds, amenityId]
    setField('amenityIds', ids)
  }

  function addExtraFeature() {
    const feature = extraInput.trim()
    if (!feature) return
    if (form.extraFeatures.length >= MAX_EXTRA_FEATURES) {
      setErrors({ ...errors, extraFeatures: `You can add at most ${MAX_EXTRA_FEATURES} extra features.` })
      return
    }
    if (!form.extraFeatures.includes(feature)) setField('extraFeatures', [...form.extraFeatures, feature])
    setErrors({ ...errors, extraFeatures: '' })
    setExtraInput('')
  }

  // Field checks that apply to every save. Returns { field: message }.
  function basicErrors() {
    const found = {}
    if (!form.title.trim()) found.title = 'Give your space a title.'
    const checks = [
      ['capacity', 'Enter a whole number of people.'],
      ['areaM2', 'Enter the area as a whole number.'],
      ['hourlyPriceIqd', 'Enter the price as a whole number of IQD.'],
      ['securityDepositIqd', 'Enter the deposit as a whole number of IQD.', 0], // 0 = no deposit
    ]
    for (const [field, message, min] of checks) {
      if (wholeNumberError(form[field], message, min)) found[field] = message
    }
    return found
  }

  // What submitting needs (same list as the backend's check, PLAN.md POST /spaces/:id/submit).
  function submitErrors() {
    const found = basicErrors()
    if (!form.categoryId) found.categoryId = 'Choose a category.'
    if (!form.capacity) found.capacity = 'Enter how many people fit.'
    if (form.lat === null) found.location = 'Put the pin on the building entrance.'
    if (!form.landmark.trim()) found.landmark = 'Add a nearby landmark.'
    if (!form.hourlyPriceIqd) found.hourlyPriceIqd = 'Enter the hourly price.'
    if (photos.length === 0) found.photos = 'Add at least one photo.'
    if (!declared) found.ownershipDeclared = 'Tick this box to submit.'
    return found
  }

  // Saves the form. Returns the saved space, or null if something went wrong.
  async function save(found) {
    setErrors(found)
    setFormError('')
    setSavedMessage('')
    if (Object.keys(found).length > 0) {
      setFormError('Fill in the highlighted fields.')
      return null
    }
    try {
      const data = await apiCall('patch', `/spaces/${id}`, toPayload(form))
      setSpace(data.space)
      return data.space
    } catch (err) {
      setFormError(err.message)
      setErrors(err.fields)
      return null
    }
  }

  async function saveDraft() {
    setSaving('draft')
    const saved = await save(basicErrors())
    if (saved) {
      setSavedMessage(
        saved.status === 'awaiting_visit' && space.status !== 'awaiting_visit'
          ? 'Saved. Because the location or capacity changed, the space needs a new verification visit.'
          : 'Saved.',
      )
    }
    setSaving('')
  }

  async function submit() {
    setSaving('submit')
    const saved = await save(submitErrors())
    if (saved) {
      try {
        await apiCall('post', `/spaces/${id}/submit`, { ownershipDeclared: true })
        navigate(`/host/spaces/${id}/visit`) // next step: book the verification visit (FR-04)
        return
      } catch (err) {
        setFormError(err.message)
        setErrors(err.fields)
      }
    }
    setSaving('')
  }

  // ---------- Photos: these change on the server straight away ----------
  async function addPhotos(event) {
    const files = [...event.target.files]
    event.target.value = '' // lets the same file be chosen again
    if (files.length === 0) return
    if (photos.length + files.length > MAX_PHOTOS) {
      setPhotoError(`A space can have at most ${MAX_PHOTOS} photos. You can add ${MAX_PHOTOS - photos.length} more.`)
      return
    }
    for (const file of files) {
      const problem = imageFileError(file)
      if (problem) {
        setPhotoError(`${file.name}: ${problem}`)
        return
      }
    }
    setPhotoError('')
    setPhotoBusy(true)
    try {
      const formData = new FormData()
      files.forEach((file) => formData.append('photos', file))
      const data = await apiCall('post', `/spaces/${id}/photos`, formData)
      setPhotos(data.photos)
    } catch (err) {
      setPhotoError(err.fields.photos || err.message)
    }
    setPhotoBusy(false)
  }

  async function deletePhoto(photo) {
    if (!window.confirm('Delete this photo?')) return
    setPhotoBusy(true)
    try {
      const data = await apiCall('delete', `/spaces/${id}/photos/${photo.id}`)
      setPhotos(data.photos)
      setPhotoError('')
    } catch (err) {
      setPhotoError(err.fields.photos || err.message) // e.g. the last photo of a submitted space
    }
    setPhotoBusy(false)
  }

  // Moves the photo at `from` to position `to` and saves the new order.
  async function movePhoto(from, to) {
    const reordered = [...photos]
    const [moved] = reordered.splice(from, 1)
    reordered.splice(to, 0, moved)
    setPhotoBusy(true)
    try {
      const data = await apiCall('put', `/spaces/${id}/photos/order`, { photoIds: reordered.map((p) => p.id) })
      setPhotos(data.photos)
    } catch (err) {
      setPhotoError(err.message)
    }
    setPhotoBusy(false)
  }

  return (
    <div className="page">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Link to="/host" className="back-link">← Your spaces</Link>
        <div className="space-form-heading">
          <h1 className="page-title">{space.title || 'Untitled space'}</h1>
          <StatusBadge status={space.status} />
          <span className="hint">Last saved {formatDate(space.updatedAt)}, {formatTime(space.updatedAt)}</span>
        </div>
      </div>

      {space.status === 'rejected' && (
        <ErrorMessage title="The admin rejected this space." message={`"${space.rejectionReason}" Fix it and submit again.`} />
      )}
      {(space.status === 'published' || space.status === 'paused') && (
        <div className="info-box">
          <Icon name="info" size={22} color="var(--navy)" />
          <p>This space is live. If you move the pin or raise the capacity, it goes back for a new verification visit before renters can book it again.</p>
        </div>
      )}

      <div className="space-form-layout">
        <nav className="space-form-nav" aria-label="Form sections">
          {sections.map(([anchor, label]) => (
            <a key={anchor} href={`#${anchor}`}>{label}</a>
          ))}
        </nav>

        <form className="space-form" onSubmit={(e) => e.preventDefault()} noValidate>
          {/* 1. Basics */}
          <section className="card section" id="basics">
            <div>
              <h2 className="section-title">Basics</h2>
              <p className="hint">Describe what people can do in the space, not only how it looks.</p>
            </div>
            <Input label="Title" name="title" value={form.title} onChange={handleChange} error={errors.title} />
            <TextArea label="Description" name="description" value={form.description} onChange={handleChange} error={errors.description} />
            <div className="grid-3">
              <Select
                label="Category"
                name="categoryId"
                placeholder="Choose…"
                options={categories.map((c) => ({ value: String(c.id), label: c.name }))}
                value={form.categoryId}
                onChange={handleChange}
                error={errors.categoryId}
              />
              <Input label="Capacity (people)" name="capacity" type="number" min="1" value={form.capacity} onChange={handleChange} error={errors.capacity} />
              <Input label="Area (m², optional)" name="areaM2" type="number" min="1" value={form.areaM2} onChange={handleChange} error={errors.areaM2} />
            </div>
          </section>

          {/* 2. Location */}
          <section className="card section" id="location">
            <div>
              <h2 className="section-title">Location</h2>
              <p className="hint">
                Once the space is published, everyone can see this pin, the written address and the landmark, along
                with your phone number.
              </p>
            </div>
            <MapPicker
              lat={form.lat}
              lng={form.lng}
              onChange={(lat, lng) => setForm({ ...form, lat, lng })}
              error={errors.location || errors.lat || errors.lng}
            />
            <div className="grid-2">
              <Select
                label="City"
                name="city"
                options={CITIES.map((city) => ({ value: city, label: city }))}
                value={form.city}
                onChange={handleChange}
                error={errors.city}
              />
              <Input
                label="Written address"
                name="addressText"
                value={form.addressText}
                onChange={handleChange}
                error={errors.addressText}
              />
            </div>
            <Input
              label="Nearby landmark"
              name="landmark"
              value={form.landmark}
              onChange={handleChange}
              error={errors.landmark}
              hint="Many addresses are informal. A landmark helps renters find you."
            />
          </section>

          {/* 3. Amenities */}
          <section className="card section" id="amenities">
            <h2 className="section-title">Amenities</h2>
            <div className="amenity-grid">
              {amenities.map((amenity) => {
                const checked = form.amenityIds.includes(amenity.id)
                return (
                  <label key={amenity.id} className={checked ? 'amenity-option checked' : 'amenity-option'}>
                    <input type="checkbox" checked={checked} onChange={() => toggleAmenity(amenity.id)} />
                    {amenity.name}
                  </label>
                )
              })}
            </div>
            <div className="field">
              <label className="label" htmlFor="extraFeature">Extra features</label>
              {form.extraFeatures.length > 0 && (
                <div className="feature-chips">
                  {form.extraFeatures.map((feature) => (
                    <span key={feature} className="feature-chip">
                      {feature}
                      <button
                        type="button"
                        aria-label={`Remove ${feature}`}
                        onClick={() => setField('extraFeatures', form.extraFeatures.filter((f) => f !== feature))}
                      >
                        <Icon name="close" size={14} strokeWidth={2.5} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="extraFeature"
                  className="input"
                  placeholder="e.g. Standing desks"
                  maxLength={MAX_EXTRA_FEATURE_LENGTH}
                  value={extraInput}
                  onChange={(e) => setExtraInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault() // add the feature instead of submitting the form
                      addExtraFeature()
                    }
                  }}
                />
                <Button variant="secondary" onClick={addExtraFeature}>Add</Button>
              </div>
              {(errors.extraFeatures || errors.amenityIds) && (
                <span className="field-error">{errors.extraFeatures || errors.amenityIds}</span>
              )}
            </div>
          </section>

          {/* 4. Price and rules */}
          <section className="card section" id="price">
            <div>
              <h2 className="section-title">Price and rules</h2>
              <p className="hint">Renters pay you in cash. The total is hours × hourly price.</p>
            </div>
            <div className="grid-2">
              <Input
                label="Hourly price (IQD)"
                name="hourlyPriceIqd"
                type="number"
                min="1"
                step="1"
                value={form.hourlyPriceIqd}
                onChange={handleChange}
                error={errors.hourlyPriceIqd}
              />
              <Input
                label="Security deposit (IQD, optional)"
                name="securityDepositIqd"
                type="number"
                min="0"
                step="1"
                value={form.securityDepositIqd}
                onChange={handleChange}
                error={errors.securityDepositIqd}
                hint="Collected at check-in and returned after check-out."
              />
            </div>
            <fieldset className="payment-choice">
              <legend className="label">When does the renter pay?</legend>
              <div className="payment-options">
                {[
                  ['start', 'At the start', 'Cash on arrival, at check-in'],
                  ['end', 'At the end', 'Cash at check-out'],
                ].map(([value, title, text]) => (
                  <label key={value} className={form.paymentTiming === value ? 'payment-option checked' : 'payment-option'}>
                    <input
                      type="radio"
                      name="paymentTiming"
                      value={value}
                      checked={form.paymentTiming === value}
                      onChange={handleChange}
                    />
                    <span>
                      <strong>{title}</strong>
                      <span className="hint">{text}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <TextArea label="House rules" name="houseRules" value={form.houseRules} onChange={handleChange} error={errors.houseRules} />
          </section>

          {/* 5. Photos */}
          <section className="card section" id="photos">
            <div>
              <h2 className="section-title">Photos</h2>
              <p className="hint">
                Add at least one photo, up to {MAX_PHOTOS}. The first photo is the cover. Photos are saved as soon as
                you add, move or delete them.
              </p>
            </div>
            <div className="photo-grid">
              {photos.map((photo, index) => (
                <div key={photo.id} className="photo-tile">
                  <img src={assetUrl(photo.url)} alt={`Photo ${index + 1}`} />
                  {index === 0 && <span className="photo-cover">Cover</span>}
                  <div className="photo-actions">
                    {index > 0 && (
                      <button type="button" onClick={() => movePhoto(index, 0)} disabled={photoBusy}>Make cover</button>
                    )}
                    {index > 0 && (
                      <button type="button" aria-label={`Move photo ${index + 1} left`} onClick={() => movePhoto(index, index - 1)} disabled={photoBusy}>←</button>
                    )}
                    {index < photos.length - 1 && (
                      <button type="button" aria-label={`Move photo ${index + 1} right`} onClick={() => movePhoto(index, index + 1)} disabled={photoBusy}>→</button>
                    )}
                    <button type="button" aria-label={`Delete photo ${index + 1}`} onClick={() => deletePhoto(photo)} disabled={photoBusy}>
                      <Icon name="close" size={14} strokeWidth={2.5} />
                    </button>
                  </div>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label className={errors.photos ? 'photo-add photo-add-error' : 'photo-add'}>
                  <Icon name="plus" size={28} />
                  {photoBusy ? 'Uploading…' : 'Add photos'}
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={addPhotos}
                    disabled={photoBusy}
                    aria-label="Add photos"
                  />
                </label>
              )}
            </div>
            {photoError && <span className="field-error">{photoError}</span>}
            {errors.photos && <span className="field-error">{errors.photos}</span>}
          </section>

          {/* 6. Submit */}
          <section className="card section" id="submit">
            {canSubmit ? (
              <>
                <div>
                  <h2 className="section-title">Submit for verification</h2>
                  <p className="hint">
                    After you submit, you'll book a short visit (in person or by video call). Your space goes live
                    when the visit is approved.
                  </p>
                </div>

                {idVerified ? (
                  <div className="id-ok">
                    <Icon name="check" strokeWidth={2.5} /> Your ID is verified. You can submit this space.
                  </div>
                ) : (
                  <div className="info-box" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    <Icon name="shield" size={22} color="var(--navy)" />
                    <p style={{ flex: '1 1 260px' }}>
                      {user.identityStatus === 'pending'
                        ? 'Your ID is being reviewed. You can save this draft now and submit it once the ID is approved.'
                        : 'You need a verified ID to submit a space. You can save this draft in the meantime.'}
                    </p>
                    <Link to="/host/verify-id" className="btn btn-primary btn-sm">
                      {user.identityStatus === 'pending' ? 'View ID status' : 'Verify my ID'}
                    </Link>
                  </div>
                )}

                <div className="declaration">
                  <Checkbox checked={declared} onChange={(e) => setDeclared(e.target.checked)} error={errors.ownershipDeclared}>
                    <strong>I confirm that I own this space or have the right to rent it out.</strong>
                    <span className="hint" style={{ display: 'block', paddingTop: 4 }}>
                      Required. Listing a space you don't control breaks the terms of use.
                    </span>
                  </Checkbox>
                </div>
              </>
            ) : (
              <h2 className="section-title">Save your changes</h2>
            )}

            <ErrorMessage message={formError} />
            {savedMessage && <p className="success-message" role="status">{savedMessage}</p>}

            <div className="space-form-buttons">
              <Button variant="secondary" onClick={saveDraft} loading={saving === 'draft'} disabled={saving !== ''}>
                {canSubmit ? 'Save draft' : 'Save changes'}
              </Button>
              {canSubmit && (
                <Button onClick={submit} loading={saving === 'submit'} disabled={saving !== '' || !idVerified}>
                  Submit for verification
                </Button>
              )}
              <span className="hint">
                You can set opening hours on the <Link to={`/host/spaces/${id}/availability`}>availability page</Link>.
              </span>
            </div>
          </section>
        </form>
      </div>
    </div>
  )
}
