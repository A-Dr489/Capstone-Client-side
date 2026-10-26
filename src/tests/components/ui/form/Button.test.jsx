import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Button from '../../../../components/ui/form/Button'
import StatusBadge from '../../../../components/ui/display/StatusBadge'
import ErrorMessage from '../../../../components/ui/display/ErrorMessage'

describe('Button', () => {
  it('is a primary, non-submitting button by default', () => {
    render(<Button>Save</Button>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveClass('btn', 'btn-primary')
    expect(button).toHaveAttribute('type', 'button')
  })

  it('applies the variant and size classes', () => {
    render(<Button variant="danger" size="sm">Reject</Button>)
    expect(screen.getByRole('button', { name: 'Reject' })).toHaveClass('btn-danger', 'btn-sm')
  })

  it('is disabled and ignores clicks while loading', async () => {
    const onClick = vi.fn()
    render(<Button loading onClick={onClick}>Save</Button>)
    const button = screen.getByRole('button', { name: 'Please wait…' })
    expect(button).toBeDisabled()
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('shows a spinner instead of "Please wait…" when asked, keeping its text for its size', () => {
    render(<Button loading spinner>Send</Button>)
    const button = screen.getByRole('button')
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button.querySelector('.btn-spinner')).toBeInTheDocument()
    expect(button).not.toHaveTextContent('Please wait')
    expect(button.querySelector('.btn-spinner-text')).toHaveTextContent('Send') // hidden, keeps the width
  })
})

describe('StatusBadge', () => {
  it('shows the readable label and colour for a known status', () => {
    render(<StatusBadge status="published" />)
    expect(screen.getByText('Published')).toHaveClass('badge-green')
  })

  it('falls back to the raw value in grey for an unknown status', () => {
    render(<StatusBadge status="something_new" />)
    expect(screen.getByText('something_new')).toHaveClass('badge-grey')
  })
})

describe('ErrorMessage', () => {
  it('renders nothing without a message', () => {
    const { container } = render(<ErrorMessage message="" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders the message as an alert', () => {
    render(<ErrorMessage message="Cannot reach the server." />)
    expect(screen.getByRole('alert')).toHaveTextContent('Cannot reach the server.')
  })
})
