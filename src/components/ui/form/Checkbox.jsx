// A checkbox with its text next to it; clicking the text ticks the box.
//   <Checkbox checked={agreed} onChange={e => setAgreed(e.target.checked)} error={errors.terms}>I agree…</Checkbox>
export default function Checkbox({ children, error, ...rest }) {
  return (
    <div className="field">
      <label className="checkbox">
        <input type="checkbox" aria-invalid={error ? 'true' : undefined} {...rest} />
        <span>{children}</span>
      </label>
      {error && <span className="field-error">{error}</span>}
    </div>
  )
}
