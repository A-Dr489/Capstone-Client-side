import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PhotoPicker from '../../../../components/ui/form/PhotoPicker'

// The picker with its own list, like a form keeps it.
function Picker({ max = 3 }) {
  const [files, setFiles] = useState([])
  return <PhotoPicker label="Photos (optional)" files={files} onChange={setFiles} max={max} />
}
const photo = (name, size = 1000, type = 'image/jpeg') => {
  const file = new File(['x'], name, { type })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

describe('PhotoPicker (dispute evidence)', () => {
  it('adds photos, removes one with ×, and hides "Add" at the limit', async () => {
    render(<Picker max={3} />)
    await userEvent.upload(screen.getByLabelText('Photos (optional)'), [photo('a.jpg'), photo('b.jpg')])
    expect(screen.getByRole('button', { name: 'Remove a.jpg' })).toBeInTheDocument()
    await userEvent.upload(screen.getByLabelText('Photos (optional)'), photo('c.jpg'))
    expect(screen.queryByLabelText('Photos (optional)')).not.toBeInTheDocument() // 3 of 3: no more "Add photos"

    await userEvent.click(screen.getByRole('button', { name: 'Remove b.jpg' }))
    expect(screen.queryByRole('button', { name: 'Remove b.jpg' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Photos (optional)')).toBeInTheDocument() // room again
  })

  it('refuses more than the limit, a wrong type and a too big file, keeping what was there', async () => {
    const user = userEvent.setup({ applyAccept: false }) // let the wrong type through to the check
    render(<Picker max={2} />)
    await user.upload(screen.getByLabelText('Photos (optional)'), photo('a.jpg'))

    await user.upload(screen.getByLabelText('Photos (optional)'), [photo('b.jpg'), photo('c.jpg')])
    expect(screen.getByText('Up to 2 photos. You can add 1 more.')).toBeInTheDocument()

    await user.upload(screen.getByLabelText('Photos (optional)'), photo('notes.pdf', 1000, 'application/pdf'))
    expect(screen.getByText('notes.pdf: Choose a JPG, PNG or WebP image.')).toBeInTheDocument()

    await user.upload(screen.getByLabelText('Photos (optional)'), photo('huge.png', 6 * 1024 * 1024, 'image/png'))
    expect(screen.getByText('huge.png: The photo must be 5 MB or smaller.')).toBeInTheDocument()

    expect(screen.getAllByRole('button', { name: /^Remove/ })).toHaveLength(1) // only a.jpg

    await user.upload(screen.getByLabelText('Photos (optional)'), photo('d.webp', 1000, 'image/webp'))
    expect(screen.queryByText(/huge.png/)).not.toBeInTheDocument() // a good one clears the message
  })
})
