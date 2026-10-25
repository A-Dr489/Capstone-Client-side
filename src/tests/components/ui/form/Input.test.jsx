import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Input from '../../../../components/ui/form/Input'
import Select from '../../../../components/ui/form/Select'
import TextArea from '../../../../components/ui/form/TextArea'

describe('Input', () => {
  it('connects the label to the input, so clicking the label focuses it', async () => {
    render(<Input label="Email" name="email" />)
    await userEvent.click(screen.getByText('Email'))
    expect(screen.getByLabelText('Email')).toHaveFocus()
  })

  it('shows the hint when there is no error', () => {
    render(<Input label="Password" name="password" hint="At least 8 characters" />)
    expect(screen.getByText('At least 8 characters')).toBeInTheDocument()
  })

  it('shows the error instead of the hint and marks the input invalid', () => {
    render(<Input label="Email" name="email" hint="Some hint" error="Email is required" />)
    const input = screen.getByLabelText('Email')
    expect(screen.getByText('Email is required')).toBeInTheDocument()
    expect(screen.queryByText('Some hint')).not.toBeInTheDocument()
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Email is required')
  })

  it('passes typing to onChange', async () => {
    const onChange = vi.fn()
    render(<Input label="Name" name="name" value="" onChange={onChange} />)
    await userEvent.type(screen.getByLabelText('Name'), 'D')
    expect(onChange).toHaveBeenCalled()
  })
})

describe('Select', () => {
  it('renders the placeholder and the options', () => {
    render(<Select label="Category" name="category" placeholder="Choose one" options={[{ value: 1, label: 'Study room' }]} />)
    expect(screen.getByRole('option', { name: 'Choose one' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Study room' })).toBeInTheDocument()
  })
})

describe('TextArea', () => {
  it('shows its error', () => {
    render(<TextArea label="Description" name="description" error="Too short" />)
    expect(screen.getByLabelText('Description')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Too short')).toBeInTheDocument()
  })
})
