// A labelled multi-line text box. Same props as Input.
export default function TextArea({ label, name, error, hint, id, ...rest }) {
  const textAreaId = id || name
  const messageId = `${textAreaId}-message`

  return (
    <div className="field">
      {label && <label className="label" htmlFor={textAreaId}>{label}</label>}
      <textarea
        id={textAreaId}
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
