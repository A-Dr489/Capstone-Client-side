import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import apiCall from '../../utils/apiCall'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Input from '../../components/ui/form/Input'

// FR-05, step 1 of a new listing: only the title. It creates the draft on the server, then opens
// the full form, so photos can be uploaded to it straight away.
export default function NewSpacePage() {
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [titleError, setTitleError] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) {
      setTitleError('Give your space a title.')
      return
    }
    setTitleError('')
    setError('')
    setSubmitting(true)
    try {
      const data = await apiCall('post', '/spaces', { title: title.trim() })
      navigate(`/host/spaces/${data.space.id}/edit`, { replace: true })
    } catch (err) {
      setError(err.message)
      setTitleError(err.fields.title || '')
      setSubmitting(false)
    }
  }

  return (
    <div className="page page-narrow">
      <Link to="/host" className="back-link">← Your spaces</Link>
      <form className="card section" onSubmit={handleSubmit} noValidate style={{ maxWidth: 640 }}>
        <h1 className="page-title">List a new space</h1>
        <p className="hint" style={{ fontSize: 15 }}>
          Start with a title. Next you'll add the details, the map pin and photos. Everything is saved as a draft
          until you submit it.
        </p>
        <ErrorMessage message={error} />
        <Input
          label="Title"
          name="title"
          placeholder="e.g. Quiet study room near Salim Street"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={titleError}
          hint="Say what it is and where, in a few words."
        />
        <div>
          <Button type="submit" loading={submitting}>Create draft</Button>
        </div>
      </form>
    </div>
  )
}
