// MOCK: the demo account list shown on the login page while VITE_USE_MOCKS=true.
// Delete with the utils/mock/ folder (and the two MOCK lines in LoginPage.jsx).
const accounts = [
  { label: 'Renter', email: 'renter@roombnb.test' },
  { label: 'Owner', email: 'owner@roombnb.test' },
  { label: 'Admin', email: 'admin@roombnb.test' },
]

export default function DemoAccounts({ onPick }) {
  if (import.meta.env.VITE_USE_MOCKS !== 'true') return null

  return (
    <div className="info-box" style={{ flexDirection: 'column', gap: 8 }}>
      <strong>Demo accounts (mock data, password: password1)</strong>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {accounts.map((account) => (
          <button
            key={account.email}
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onPick(account.email, 'password1')}
          >
            {account.label}
          </button>
        ))}
      </div>
    </div>
  )
}
