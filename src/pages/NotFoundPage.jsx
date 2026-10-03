import { Link } from 'react-router-dom'

// Shown for any URL that doesn't match a route.
export default function NotFoundPage() {
  return (
    <div className="page page-narrow" style={{ alignItems: 'flex-start' }}>
      <h1 className="page-title">Page not found</h1>
      <p className="hint" style={{ fontSize: 15 }}>The page you are looking for doesn't exist or has moved.</p>
      <Link to="/" className="btn btn-primary">Go to the home page</Link>
    </div>
  )
}
