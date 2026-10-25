import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import SpaceCard from '../../../../components/ui/space/SpaceCard'

const space = {
  id: 'abc',
  title: 'Quiet study room – Bakhtiary',
  categoryName: 'Study room',
  capacity: 1,
  city: 'Sulaimani',
  hourlyPriceIqd: 7500,
  avgRating: 4,
  reviewCount: 1,
  coverPhotoUrl: '/uploads/spaces/abc/1.jpg',
}

function renderCard(props) {
  return render(
    <MemoryRouter>
      <SpaceCard space={space} {...props} />
    </MemoryRouter>,
  )
}

describe('SpaceCard', () => {
  it("links to the space's page and shows its details", () => {
    renderCard()
    const card = screen.getByRole('link')
    expect(card).toHaveAttribute('href', '/spaces/abc')
    expect(screen.getByRole('heading', { name: 'Quiet study room – Bakhtiary' })).toBeInTheDocument()
    expect(screen.getByText('Study room · up to 1 person · Sulaimani')).toBeInTheDocument()
    expect(screen.getByText('7,500 IQD')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Rated 4.0 out of 5 from 1 review' })).toBeInTheDocument()
    expect(card.querySelector('img')).toHaveAttribute('src', '/uploads/spaces/abc/1.jpg')
    expect(screen.queryByText(/km away/)).not.toBeInTheDocument() // only search results have a distance
  })

  it('shows "New" without reviews, and the distance in search results', () => {
    renderCard({ space: { ...space, avgRating: null, reviewCount: 0, distanceKm: 2.4, coverPhotoUrl: null } })
    expect(screen.getByText('New')).toBeInTheDocument()
    expect(screen.getByText('2.4 km away')).toBeInTheDocument()
  })
})
