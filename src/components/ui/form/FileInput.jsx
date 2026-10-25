import { useEffect, useMemo } from 'react'
import Icon from '../display/Icon'
import './FileInput.css'

// A dashed drop box for choosing one image, with a preview once a file is picked.
//   <FileInput label="ID card – front" file={front} onChange={setFront} />
// `file` is a File object (or null). `onChange` receives the new File.
export default function FileInput({
  label,
  file,
  onChange,
  hint = 'JPG, PNG or WebP, up to 5 MB',
  accept = 'image/jpeg,image/png,image/webp',
  error,
}) {
  function handleChange(event) {
    const chosen = event.target.files[0]
    if (chosen) onChange(chosen)
  }

  // An object URL shows a local preview without uploading. It is made once per file
  // and released when the file changes. (jsdom, used by the tests, has no createObjectURL.)
  const previewUrl = useMemo(() => (file && URL.createObjectURL ? URL.createObjectURL(file) : null), [file])
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  return (
    <div className="field">
      {label && <span className="label">{label}</span>}
      {file ? (
        <div className="file-preview">
          {previewUrl ? <img src={previewUrl} alt={`Preview of ${label}`} /> : <Icon name="image" size={34} />}
          <span className="file-name">{file.name}</span>
          <label className="btn btn-secondary btn-sm">
            Replace photo
            <input type="file" accept={accept} onChange={handleChange} className="sr-only" />
          </label>
        </div>
      ) : (
        <label className={error ? 'file-drop file-drop-error' : 'file-drop'}>
          <Icon name="upload" size={30} color="var(--link)" />
          <span className="file-drop-title">Choose a photo</span>
          <span className="hint">{hint}</span>
          <input type="file" accept={accept} onChange={handleChange} className="sr-only" aria-label={label} />
        </label>
      )}
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}
