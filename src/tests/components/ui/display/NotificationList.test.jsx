import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import NotificationList from '../../../../components/ui/display/NotificationList'

vi.mock('../../../../utils/apiCall', () => ({ default: vi.fn(() => Promise.resolve({ ok: true })) }))

const note = (extra) => ({ id: 'n1', type: 'booking_accepted', title: 'Accepted', body: 'See you soon.', link: '/bookings/12', readAt: '2026-11-16T10:00:00Z', createdAt: '2026-11-16T10:00:00Z', ...extra })

function renderList(items) {
  return render(
    <MemoryRouter initialEntries={['/notifications']}>
      <Routes>
        <Route path="/notifications" element={<NotificationList items={items} onRead={() => {}} />} />
        <Route path="/bookings/:id" element={<p>Booking page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('NotificationList (security pass, Phase 4.D)', () => {
  it('opens its link when it is one of our pages', async () => {
    renderList([note()])
    await userEvent.click(screen.getByRole('button', { name: /Accepted/ }))
    expect(screen.getByText('Booking page')).toBeInTheDocument()
  })

  it('shows HTML in a title or body as plain text, and never follows an outside link', async () => {
    const attack = '<img src=x onerror="alert(1)"><script>alert(2)</script>'
    const { container } = renderList([note({ title: attack, body: attack, link: 'https://evil.example/login' })])
    expect(screen.getAllByText(attack)).toHaveLength(2) // shown as the characters themselves
    expect(container.querySelector('img, script')).toBeNull() // nothing was turned into HTML
    await userEvent.click(screen.getByRole('button', { name: /alert\(1\)/ }))
    expect(screen.queryByText('Booking page')).not.toBeInTheDocument()
    expect(screen.getAllByText(attack)).toHaveLength(2) // still on the list
  })
})
