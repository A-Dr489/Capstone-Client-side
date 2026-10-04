// Runs before every test file.
// Adds matchers such as expect(element).toBeInTheDocument().
import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// findBy… waits up to 5 s instead of 1 s. When all test files run at the same time, the first
// render of the whole app (with the map library) can take over a second. Passing tests still
// finish as soon as the element appears; only a real failure waits the full 5 s.
configure({ asyncUtilTimeout: 5000 })

// Remove whatever the previous test rendered.
afterEach(() => {
  cleanup()
})
