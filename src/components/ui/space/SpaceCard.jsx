import { Link } from 'react-router-dom'
import assetUrl from '../../../utils/assetUrl'
import { formatPrice } from '../../../utils/format'
import Icon from '../display/Icon'
import StarRating from '../display/StarRating'
import './SpaceCard.css'

// A published space in a list (search results, a public profile). The whole card links to its page.
//   <SpaceCard space={item} />                          a tall card, for grids
//   <SpaceCard space={item} horizontal highlighted />   photo on the left, for the search list
// - highlighted: a light border (the pointer is over its price tag)
// - selected:    a strong navy ring and tint (its price tag was clicked), easy to spot in a long list
// `space` is a list item from the API: id, title, categoryName, capacity, city, hourlyPriceIqd,
// avgRating, reviewCount, coverPhotoUrl, and distanceKm in search results.
// Other props (onMouseEnter…) are passed to the link.
export default function SpaceCard({ space, horizontal, highlighted, selected, ...rest }) {
  let className = 'card space-card'
  if (horizontal) className += ' space-card-horizontal'
  if (highlighted) className += ' space-card-highlighted'
  if (selected) className += ' space-card-selected'

  return (
    <Link to={`/spaces/${space.id}`} id={`space-${space.id}`} className={className} {...rest}>
      <div className="space-card-photo">
        {space.coverPhotoUrl ? <img src={assetUrl(space.coverPhotoUrl)} alt="" /> : <Icon name="image" size={34} />}
      </div>
      <div className="space-card-body">
        <div className="space-card-top">
          <h3 className="space-card-title">{space.title}</h3>
          <StarRating rating={space.avgRating} count={space.reviewCount} />
        </div>
        <p className="hint" style={{ fontSize: 14 }}>
          {space.categoryName} · up to {space.capacity} {space.capacity === 1 ? 'person' : 'people'} · {space.city}
        </p>
        <div className="space-card-bottom">
          <p className="space-card-price">
            {formatPrice(space.hourlyPriceIqd)} <span>/ hour</span>
          </p>
          {space.distanceKm !== undefined && <p className="hint">{space.distanceKm} km away</p>}
        </div>
      </div>
    </Link>
  )
}
