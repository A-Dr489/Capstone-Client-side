// A button in one of the design's styles.
//   <Button onClick={save}>Save</Button>
//   <Button variant="secondary" size="sm">Edit</Button>
//   <Button loading={saving}>Save</Button>   -> disabled and shows "Please wait…"
// For a link that looks like a button, use <Link className="btn btn-primary"> instead.
export default function Button({
  variant = 'primary', // primary | secondary | danger | ghost
  size,                // "sm" for the smaller button
  fullWidth = false,
  loading = false,
  type = 'button',
  disabled,
  children,
  ...rest
}) {
  let className = `btn btn-${variant}`
  if (size === 'sm') className += ' btn-sm'
  if (fullWidth) className += ' btn-full'

  return (
    <button type={type} className={className} disabled={disabled || loading} {...rest}>
      {loading ? 'Please wait…' : children}
    </button>
  )
}
