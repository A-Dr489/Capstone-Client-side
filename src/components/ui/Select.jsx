// A labelled dropdown.
//   <Select label="Category" name="categoryId" value={id} onChange={...}
//           options={[{ value: 1, label: 'Study room' }]} placeholder="Choose a category" />
export default function Select({ label, name, options = [], placeholder, error, hint, id, ...rest }) {
  const selectId = id || name
  const messageId = `${selectId}-message`

  return (
    <div className="field">
      {label && <label className="label" htmlFor={selectId}>{label}</label>}
      <select
        id={selectId}
        name={name}
        className={error ? 'input input-error' : 'input'}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error || hint ? messageId : undefined}
        {...rest}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      {error && <span className="field-error" id={messageId}>{error}</span>}
      {!error && hint && <span className="hint" id={messageId}>{hint}</span>}
    </div>
  )
}
