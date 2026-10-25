import { useState } from 'react'
import assetUrl from '../../../utils/assetUrl'
import Icon from '../display/Icon'
import './PhotoGallery.css'

// A space's photos: one large photo with ‹ › buttons and a counter, and the thumbnails under it.
//   <PhotoGallery photos={space.photos} title={space.title} />
// `photos` is [{ id, url, position }], cover first (the API's order).
export default function PhotoGallery({ photos, title }) {
  const [index, setIndex] = useState(0)
  const count = photos.length

  if (count === 0) {
    return (
      <div className="gallery-main gallery-empty">
        <Icon name="image" size={40} />
        <span>No photos yet</span>
      </div>
    )
  }

  return (
    <div className="gallery">
      <div className="gallery-main">
        <img src={assetUrl(photos[index].url)} alt={`Photo ${index + 1} of ${count}: ${title}`} />
        {count > 1 && (
          <>
            <button type="button" className="gallery-arrow gallery-prev" aria-label="Previous photo" onClick={() => setIndex((index - 1 + count) % count)}>
              <Icon name="chevronLeft" size={22} />
            </button>
            <button type="button" className="gallery-arrow gallery-next" aria-label="Next photo" onClick={() => setIndex((index + 1) % count)}>
              <Icon name="chevronRight" size={22} />
            </button>
            <span className="gallery-count">
              {index + 1} / {count}
            </span>
          </>
        )}
      </div>

      {count > 1 && (
        <div className="gallery-thumbs">
          {photos.map((photo, i) => (
            <button
              key={photo.id}
              type="button"
              className={i === index ? 'gallery-thumb gallery-thumb-active' : 'gallery-thumb'}
              aria-label={`Show photo ${i + 1}`}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              <img src={assetUrl(photo.url)} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
