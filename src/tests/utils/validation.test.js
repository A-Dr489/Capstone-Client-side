import { describe, expect, it } from 'vitest'
import { emailError, passwordError, phoneError, toFullPhone, toLocalPhone } from '../../utils/validation'

describe('validation helpers', () => {
  it('checks emails', () => {
    expect(emailError('')).toBe('Enter your email address.')
    expect(emailError('dara@')).not.toBe('')
    expect(emailError('dara@example.com')).toBe('')
    expect(emailError('  dara@example.com  ')).toBe('')
  })

  it('needs passwords of 8+ characters with a letter and a number', () => {
    expect(passwordError('abc1')).toBe('Use at least 8 characters.')
    expect(passwordError('abcdefgh')).toBe('Use at least one letter and one number.')
    expect(passwordError('12345678')).toBe('Use at least one letter and one number.')
    expect(passwordError('password1')).toBe('')
  })

  it('accepts Iraqi mobile numbers with or without the leading 0 and spaces', () => {
    expect(phoneError('770 123 4567')).toBe('')
    expect(phoneError('07701234567')).toBe('')
    expect(phoneError('750-987-6543')).toBe('')
    expect(phoneError('123')).not.toBe('')
    expect(phoneError('6701234567')).not.toBe('') // must start with 7
  })

  it('converts between the typed number and the +964 format', () => {
    expect(toFullPhone('0770 123 4567')).toBe('+9647701234567')
    expect(toFullPhone('770-123-4567')).toBe('+9647701234567')
    expect(toLocalPhone('+9647701234567')).toBe('770 123 4567')
    expect(toLocalPhone(null)).toBe('')
  })
})
