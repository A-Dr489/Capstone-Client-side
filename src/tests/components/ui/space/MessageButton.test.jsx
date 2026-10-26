import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext } from '../../../../contexts/AuthContext'
import apiCall from '../../../../utils/apiCall'
import MessageButton from '../../../../components/ui/space/MessageButton'
import { backendError, fakeApi, owner, renter } from '../../../testUtils'

vi.mock('../../../../utils/apiCall', () => ({ default: vi.fn() }))

function renderButton(user, props) {
  return render(
    <AuthContext.Provider value={{ user }}>
      <MemoryRouter initialEntries={['/here']}>
        <Routes>
          <Route path="/here" element={<MessageButton {...props} />} />
          <Route path="/messages/:id" element={<h1>Chat page</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('MessageButton', () => {
  it('starts (or finds) the conversation about the space and opens it', async () => {
    fakeApi({ 'post /conversations': { conversation: { id: 'c5' } } })
    renderButton(renter, { spaceId: 's1', ownerId: 'u9' })
    await userEvent.click(screen.getByRole('button', { name: 'Message the owner' }))
    expect(await screen.findByRole('heading', { name: 'Chat page' })).toBeInTheDocument()
    expect(apiCall).toHaveBeenCalledWith('post', '/conversations', { spaceId: 's1' })
  })

  it('lets an owner write to someone who booked their space', async () => {
    fakeApi({ 'post /conversations': { conversation: { id: 'c6' } } })
    renderButton(owner, { spaceId: 's1', renterId: 'u3', label: 'Message the renter' })
    await userEvent.click(screen.getByRole('button', { name: 'Message the renter' }))
    expect(apiCall).toHaveBeenCalledWith('post', '/conversations', { spaceId: 's1', renterId: 'u3' })
  })

  it('asks a visitor to log in, and shows nothing on your own space', () => {
    fakeApi({})
    const { unmount } = renderButton(null, { spaceId: 's1', ownerId: 'u9' })
    expect(screen.getByRole('link', { name: 'Log in to message the owner' })).toHaveAttribute('href', '/login')
    unmount()
    renderButton({ ...owner, id: 'u9' }, { spaceId: 's1', ownerId: 'u9' })
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('needs a confirmed email, and shows a refusal', async () => {
    fakeApi({})
    const { unmount } = renderButton({ ...renter, emailVerified: false }, { spaceId: 's1' })
    expect(screen.getByRole('button', { name: 'Message the owner' })).toBeDisabled()
    expect(screen.getByText('Confirm your email address to send messages.')).toBeInTheDocument()
    unmount()
    fakeApi({
      'post /conversations': () => {
        throw backendError(403, 'You can only message people who booked or requested your space.')
      },
    })
    renderButton(owner, { spaceId: 's1', renterId: 'u3', label: 'Message the renter' })
    await userEvent.click(screen.getByRole('button', { name: 'Message the renter' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('You can only message people who booked')
  })
})
