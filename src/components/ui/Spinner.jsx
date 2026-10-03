// Shown while a page waits for data. role="status" makes screen readers announce it.
export default function Spinner({ text = 'Loading…' }) {
  return (
    <p role="status" className="hint" style={{ padding: '40px 0', textAlign: 'center', fontSize: 15 }}>
      {text}
    </p>
  )
}
