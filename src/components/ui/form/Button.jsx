// A button in one of the design's styles.
//   <Button onClick={save}>Save</Button>
//   <Button variant="secondary" size="sm">Edit</Button>
//   <Button loading={saving}>Save</Button>           -> disabled and shows "Please wait…"
//   <Button loading={sending} spinner>Send</Button>  -> disabled and shows a spinning circle instead,
//                                                       keeping the button's width (e.g. the chat's Send)
// For a link that looks like a button, use <Link className="btn btn-primary"> instead.
export default function Button({
  variant = 'primary', // primary | secondary | danger | ghost
  size,                // "sm" for the smaller button
  fullWidth = false,
  loading = false,
  spinner = false,
  type = 'button',
  disabled,
  children,
  ...rest
}) {
  let className = `btn btn-${variant}`
  if (size === 'sm') className += ' btn-sm'
  if (fullWidth) className += ' btn-full'

  let content = children
  if (loading && spinner) {
    // The text stays (invisible) so the button keeps its size; the circle sits on top of it.
    className += ' btn-spinning'
    content = (
      <>
        <span className="btn-spinner" aria-hidden="true" />
        <span className="btn-spinner-text">{children}</span>
      </>
    )
  } else if (loading) {
    content = 'Please wait…'
  }

  return (
    <button type={type} className={className} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {content}
    </button>
  )
}
