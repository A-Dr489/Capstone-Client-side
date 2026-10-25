import assetUrl from '../../../utils/assetUrl'

// The user's profile photo, or their initials in a circle when there is no photo.
//   <Avatar user={user} size={36} />
export default function Avatar({ user, size = 36 }) {
  const style = {
    width: size,
    height: size,
    borderRadius: '50%',
    flexShrink: 0,
    objectFit: 'cover',
  }

  if (user.profilePhotoUrl) {
    return <img src={assetUrl(user.profilePhotoUrl)} alt="" style={style} />
  }

  return (
    <span
      aria-hidden="true"
      style={{
        ...style,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#d8e1f0',
        color: 'var(--navy)',
        fontWeight: 700,
        fontSize: Math.round(size * 0.36),
      }}
    >
      {initials(user.fullName)}
    </span>
  )
}

// "Dara Kamal" -> "DK"
function initials(fullName) {
  return fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('')
}
