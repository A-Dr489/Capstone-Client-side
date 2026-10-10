import { afterEach, describe, expect, it, vi } from 'vitest'

// assetUrl reads VITE_API_URL once, when the file is first loaded, so each test loads a fresh copy.
async function loadAssetUrl(apiUrl) {
  vi.stubEnv('VITE_API_URL', apiUrl)
  vi.resetModules()
  return (await import('../../utils/assetUrl')).default
}

describe('assetUrl', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('leaves addresses alone while the frontend and the API share one domain', async () => {
    const assetUrl = await loadAssetUrl('')
    expect(assetUrl('/uploads/a.jpg')).toBe('/uploads/a.jpg')
  })

  it("points relative addresses at the API's domain when the API is somewhere else", async () => {
    const assetUrl = await loadAssetUrl('https://api.example.com/api')
    expect(assetUrl('/uploads/a.jpg')).toBe('https://api.example.com/uploads/a.jpg')
    expect(assetUrl('/api/files/id.jpg?exp=1&sig=2')).toBe('https://api.example.com/api/files/id.jpg?exp=1&sig=2')
  })

  it('never changes local previews, full addresses or a missing photo', async () => {
    const assetUrl = await loadAssetUrl('https://api.example.com/api')
    expect(assetUrl('blob:http://localhost/123')).toBe('blob:http://localhost/123')
    expect(assetUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg')
    expect(assetUrl(null)).toBe(null)
  })
})
