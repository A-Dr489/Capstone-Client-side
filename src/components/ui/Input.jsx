// A labelled text input with an optional hint and error message.
//   <Input label="Email" name="email" type="email" value={email} onChange={e => setEmail(e.target.value)} error={errors.email} />
// Any extra prop (type, placeholder, readOnly…) is passed to the <input>.
export default function Input({ label, name, error, hint, id, ...rest }) {
  const inputId = id || name
  const messageId = `${inputId}-message`

  return (
    <div className="field">
      {label && <label className="label" htmlFor={inputId}>{label}</label>}
      <input
        id={inputId}
        name={name}
        className={error ? 'input input-error' : 'input'}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error || hint ? messageId : undefined}
        {...rest}
      />
      {error && <span className="field-error" id={messageId}>{error}</span>}
      {!error && hint && <span className="hint" id={messageId}>{hint}</span>}
    </div>
  )
}
