import { describe, expect, it } from 'vitest'
import safeLink from '../../utils/safeLink'

describe('safeLink (security pass, Phase 4.D)', () => {
  it("keeps RoomBnB's own paths", () => {
    expect(safeLink('/bookings/12')).toBe('/bookings/12')
    expect(safeLink('/disputes/d1?x=1#top')).toBe('/disputes/d1?x=1#top')
    expect(safeLink('/')).toBe('/')
  })

  it('drops anything that could leave the site', () => {
    expect(safeLink('https://evil.example/login')).toBeNull()
    expect(safeLink('//evil.example')).toBeNull()
    expect(safeLink('/\\evil.example')).toBeNull()
    expect(safeLink('javascript:alert(1)')).toBeNull()
    expect(safeLink('bookings/12')).toBeNull()
    expect(safeLink('')).toBeNull()
    expect(safeLink(null)).toBeNull()
    expect(safeLink(undefined)).toBeNull()
  })
})
