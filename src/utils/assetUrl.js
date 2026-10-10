// Image and file addresses from the API are relative: "/uploads/abc.jpg" (public photos) or
// "/api/files/…" (private ID photos). That only works while the frontend and the API share one
// domain (as in development, through the Vite proxy). When the frontend is hosted on its own
// site (VITE_API_URL is set), they must point at the API's domain instead.
//   <img src={assetUrl(photo.url)} />
// Local previews ("blob:…") and full addresses are returned unchanged.
const API_ORIGIN = import.meta.env.VITE_API_URL ? new URL(import.meta.env.VITE_API_URL).origin : ''

export default function assetUrl(url) {
  return url && url.startsWith('/') ? API_ORIGIN + url : url
}
