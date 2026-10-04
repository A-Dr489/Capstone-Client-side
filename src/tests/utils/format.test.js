import { describe, expect, it } from 'vitest'
import {
  formatDate,
  formatMonthYear,
  formatPhone,
  formatPrice,
  formatShortDate,
  formatTime,
  formatTimeRange,
  sulaimaniDate,
  toUtcIso,
} from '../../utils/format'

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
    // regression: some browsers write "Sept"; every month must be 3 letters
    expect(formatDate('2026-09-20T12:00:00Z')).toBe('Sun 20 Sep 2026')
  })

  it('formats short dates without the year', () => {
    expect(formatShortDate('2026-10-07T13:00:00Z')).toBe('Wed 7 Oct')
    expect(formatShortDate('2026-12-24T09:00:00Z')).toBe('Thu 24 Dec')
  })

  it('formats times as 24-hour Sulaimani time', () => {
    expect(formatTime('2026-10-07T13:00:00Z')).toBe('16:00')
    expect(formatTime('2026-10-07T21:00:00Z')).toBe('00:00')
  })

  it('formats a time range with an en dash', () => {
    expect(formatTimeRange('2026-10-07T14:00:00Z', '2026-10-07T19:00:00Z')).toBe('17:00 – 22:00')
  })

  it('formats a month and year in Sulaimani time', () => {
    expect(formatMonthYear('2026-09-14T09:00:00Z')).toBe('September 2026')
    // 22:00 UTC on 30 Sep is already 1 Oct in Sulaimani
    expect(formatMonthYear('2026-09-30T22:00:00Z')).toBe('October 2026')
  })

  it('turns a Sulaimani date and hour into UTC, including 24:00', () => {
    expect(toUtcIso('2026-10-20', '09:00')).toBe('2026-10-20T06:00:00.000Z')
    expect(toUtcIso('2026-10-20', '00:00')).toBe('2026-10-19T21:00:00.000Z')
    expect(toUtcIso('2026-10-20', '24:00')).toBe('2026-10-20T21:00:00.000Z')
  })

  it('gives the Sulaimani calendar date of a UTC time', () => {
    expect(sulaimaniDate('2026-10-19T21:00:00Z')).toBe('2026-10-20') // already the 20th in Iraq
    expect(sulaimaniDate('2026-10-20T20:59:00Z')).toBe('2026-10-20')
  })

  it('formats +964 phone numbers in groups and leaves others alone', () => {
    expect(formatPhone('+9647701234567')).toBe('+964 770 123 4567')
    expect(formatPhone('12345')).toBe('12345')
  })
})
