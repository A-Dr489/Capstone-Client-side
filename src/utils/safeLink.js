// Links that come from the server (a notification's link, a report's "Open it") must stay inside
// RoomBnB: only a path like "/bookings/12" is followed. Anything else (a full address, "//other.site",
// "javascript:…") becomes null, so a bad or tampered link can't send someone to another site.
// (Security pass, Phase 4.D.)
//   const to = safeLink(notification.link)   // "/bookings/12" or null
export default function safeLink(link) {
  return typeof link === 'string' && /^\/(?![/\\])/.test(link) ? link : null
}
