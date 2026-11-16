import { useEffect, useMemo, useState } from 'react'
import { imageFileError } from '../../../utils/validation'
import Icon from '../display/Icon'
import './PhotoPicker.css'

// Several photos chosen before sending a form (dispute evidence, Phase 4.B), with previews and ×.
//   <PhotoPicker label="Photos (optional)" files={photos} onChange={setPhotos} max={5} error={…} />
// `files` is an array of File objects; nothing is uploaded until the form is sent.
export default function PhotoPicker({ label, files, onChange, max, error }) {
  const [problem, setProblem] = useState('')

  // Local previews (jsdom, used by the tests, has no createObjectURL).
  const previews = useMemo(() => files.map((f) => (URL.createObjectURL ? URL.createObjectURL(f) : null)), [files])
  useEffect(() => () => previews.forEach((url) => url && URL.revokeObjectURL(url)), [previews])

  function add(event) {
    const chosen = Array.from(event.target.files)
    event.target.value = '' // so the same file can be chosen again after removing it
    if (files.length + chosen.length > max) {
      setProblem(`Up to ${max} photos. You can add ${max - files.length} more.`)
      return
    }
    for (const file of chosen) {
      const bad = imageFileError(file)
      if (bad) {
        setProblem(`${file.name}: ${bad}`)
        return
      }
    }
    setProblem('')
    onChange([...files, ...chosen])
  }

  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className="photo-picker">
        {files.map((file, i) => (
          <div key={`${file.name}-${i}`} className="photo-picker-item">
            {previews[i] ? <img src={previews[i]} alt={file.name} /> : <Icon name="image" size={26} />}
            <button type="button" aria-label={`Remove ${file.name}`} onClick={() => onChange(files.filter((f) => f !== file))}>
              <Icon name="close" size={14} strokeWidth={3} />
            </button>
          </div>
        ))}
        {files.length < max && (
          <label className="photo-picker-add">
            <Icon name="plus" size={22} />
            <span>Add photos</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={add} className="sr-only" aria-label={label} />
          </label>
        )}
      </div>
      <span className="hint">JPG, PNG or WebP, up to 5 MB each, at most {max}.</span>
      {(problem || error) && <span className="field-error">{problem || error}</span>}
    </div>
  )
}
