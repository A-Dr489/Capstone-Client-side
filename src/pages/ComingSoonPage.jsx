// Placeholder for menu links whose pages come in a later sprint
// (My bookings, Messages, Notifications: Sprint 3; the admin dashboard: Sprint 4).
// Replace the route in App.jsx when the real page exists.
//   <ComingSoonPage title="My bookings" sprint={3} />
export default function ComingSoonPage({ title, sprint }) {
  return (
    <div className="page page-narrow">
      <h1 className="page-title">{title}</h1>
      <p className="hint" style={{ fontSize: 15 }}>This page is coming in Sprint {sprint}.</p>
    </div>
  )
}
