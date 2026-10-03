// A phone field with a fixed "+964" box in front, as in the design.
// The value is only the local part ("770 123 4567"); use toFullPhone() from
// utils/validation.js before sending it to the backend.
export default function PhoneInput({ label = 'Phone number', name = 'phone', error, hint, ...rest }) {
  const messageId = `${name}-message`

  return (
    <div className="field">
      <label className="label" htmlFor={name}>{label}</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            height: 44,
            padding: '0 14px',
            border: '1px solid var(--border-input)',
            borderRadius: 'var(--radius)',
            background: 'var(--bg)',
            color: 'var(--text-2)',
            fontSize: 15,
          }}
        >
          +964
        </span>
        <input
          id={name}
          name={name}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="770 123 4567"
          className={error ? 'input input-error' : 'input'}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error || hint ? messageId : undefined}
          {...rest}
        />
      </div>
      {error && <span className="field-error" id={messageId}>{error}</span>}
      {!error && hint && <span className="hint" id={messageId}>{hint}</span>}
    </div>
  )
}
