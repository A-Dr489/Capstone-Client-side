import { describe, expect, it } from 'vitest'
import { formatDate, formatPrice, formatTime, formatTimeRange } from '../../utils/format'

describe('format helpers', () => {
  it('formats IQD prices with thousands separators', () => {
    expect(formatPrice(15000)).toBe('15,000 IQD')
    expect(formatPrice(0)).toBe('0 IQD')
    expect(formatPrice('250000')).toBe('250,000 IQD')
  })

  it('formats dates in Sulaimani time (UTC+3)', () => {
    expect(formatDate('2026-10-07T13:00:00Z')).toBe('Wed 7 Oct 2026')
    // 22:30 UTC on the 7th is already 01:30 on the 8th in Sulaimani
    expect(formatDate('2026-10-07T22:30:00Z')).toBe('Thu 8 Oct 2026')
  })

  it('formats times as 24-hour Sulaimani time', () => {
    expect(formatTime('2026-10-07T13:00:00Z')).toBe('16:00')
    expect(formatTime('2026-10-07T21:00:00Z')).toBe('00:00')
  })

  it('formats a time range with an en dash', () => {
    expect(formatTimeRange('2026-10-07T14:00:00Z', '2026-10-07T19:00:00Z')).toBe('17:00 – 22:00')
  })
})
