// Runs before every test file.
// Adds matchers such as expect(element).toBeInTheDocument().
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Remove whatever the previous test rendered.
afterEach(() => {
  cleanup()
})
