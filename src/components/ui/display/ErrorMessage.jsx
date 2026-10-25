import Icon from './Icon'

// A red box for an error, e.g. the message from a failed apiCall.
// Renders nothing when `message` is empty, so it can always be placed in the page:
//   <ErrorMessage message={error} />
export default function ErrorMessage({ message, title }) {
  if (!message) return null

  return (
    <div
      role="alert"
      style={{
        display: 'flex',
        gap: 12,
        alignItems: 'flex-start',
        padding: '14px 16px',
        borderRadius: 12,
        background: '#fbe3e3',
        border: '1px solid #f0c4c5',
        color: '#7a1b1f',
        fontSize: 14,
        lineHeight: 1.5,
      }}
    >
      <Icon name="alert" size={20} />
      <div>
        {title && <strong>{title} </strong>}
        {message}
      </div>
    </div>
  )
}
