// Form checks shared by the register, profile and reset-password pages.
// Each function returns an error message, or '' when the value is fine.
// The backend checks the same rules again; these only give faster feedback.

export function emailError(email) {
  if (!email.trim()) return 'Enter your email address.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address, like you@example.com.'
  return ''
}

// At least 8 characters, with a letter and a number.
export function passwordError(password) {
  if (password.length < 8) return 'Use at least 8 characters.'
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Use at least one letter and one number.'
  return ''
}

// The phone is typed without the +964 prefix, e.g. "770 123 4567" or "0770 123 4567".
export function phoneError(localPhone) {
  if (!/^7\d{9}$/.test(phoneDigits(localPhone))) return 'Enter an Iraqi mobile number, like 770 123 4567.'
  return ''
}

// "0770 123 4567" -> "+9647701234567" (the format sent to the backend)
export function toFullPhone(localPhone) {
  return `+964${phoneDigits(localPhone)}`
}

// "+9647701234567" -> "770 123 4567" (to fill the input that sits next to the +964 box)
export function toLocalPhone(fullPhone) {
  const digits = (fullPhone || '').replace(/^\+964/, '')
  return digits.length === 10 ? `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}` : digits
}

// Photos (profile photo, ID card): JPG, PNG or WebP, up to 5 MB. The backend has the same limits.
export function imageFileError(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'Choose a JPG, PNG or WebP image.'
  if (file.size > 5 * 1024 * 1024) return 'The photo must be 5 MB or smaller.'
  return ''
}

// Keeps only the digits and drops a leading 0.
function phoneDigits(localPhone) {
  return localPhone.replace(/\D/g, '').replace(/^0/, '')
}
