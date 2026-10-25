import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FileInput from '../../../../components/ui/form/FileInput'

describe('FileInput', () => {
  it('shows the drop box when no file is chosen and reports the chosen file', async () => {
    const onChange = vi.fn()
    render(<FileInput label="ID card – front" file={null} onChange={onChange} />)

    const file = new File(['img'], 'id-front.jpg', { type: 'image/jpeg' })
    await userEvent.upload(screen.getByLabelText('ID card – front'), file)

    expect(screen.getByText('Choose a photo')).toBeInTheDocument()
    expect(onChange).toHaveBeenCalledWith(file)
  })

  it('shows the file name and a Replace button once a file is chosen', () => {
    const file = new File(['img'], 'id-front.jpg', { type: 'image/jpeg' })
    render(<FileInput label="ID card – front" file={file} onChange={() => {}} />)

    expect(screen.getByText('id-front.jpg')).toBeInTheDocument()
    expect(screen.getByText('Replace photo')).toBeInTheDocument()
  })
})
