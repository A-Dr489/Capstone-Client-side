import Icon from '../components/ui/Icon'

// Temporary home page. The map search (FR-09) replaces it in Sprint 2.
export default function HomePage() {
  return (
    <div className="page page-narrow">
      <div className="card section" style={{ alignItems: 'center', textAlign: 'center', padding: '56px 28px' }}>
        <Icon name="pin" size={40} color="var(--navy)" />
        <h1 className="page-title">Find a space by the hour</h1>
        <p className="hint" style={{ fontSize: 15, maxWidth: 460 }}>
          Map search is coming in Sprint 2. For now you can create an account, verify your identity and list a space.
        </p>
      </div>
    </div>
  )
}
