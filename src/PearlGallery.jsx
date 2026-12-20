import React, { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Expand, Rotate3D, X } from 'lucide-react'
import './gallery.css'

// Exterior camera angles are in radians. These are visual matches to the
// photographs, independent of the user's current 3D view and saved settings.
const photos = [
  {
    file: 'pearl-trail',
    title: 'Bikes on board',
    alt: 'Pearl from the rear driver’s side, with two bikes on the hitch rack in the autumn woods.',
    azimuth: 2.32,
    elevation: 0.105,
  },
  {
    file: 'pearl-cabin',
    title: 'By the cabin',
    alt: 'Pearl from the front passenger side on a wooded drive beside a dark cabin.',
    azimuth: -0.64,
    elevation: 0.19,
  },
]

export function PearlGallery({ index, select, onClose, onMatch }) {
  const start = useRef(null)
  const [failed, setFailed] = useState(false)
  const photo = photos[index]
  const url = import.meta.env.BASE_URL + 'images/' + photo.file + '.webp'
  const step = (delta) => {
    setFailed(false)
    select((i) => (i + delta + photos.length) % photos.length)
  }
  useEffect(() => {
    function handleKey(e) {
      if (e.altKey || e.metaKey || e.ctrlKey || document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'ArrowRight') step(1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  })

  return (
    <div className="pearl-gallery" role="region" aria-label="Photos of Pearl" aria-roledescription="carousel">
      <div
        className="photo-frame"
        onTouchStart={(e) => {
          start.current = e.touches.length === 1 ? e.touches[0] : null
        }}
        onTouchCancel={() => { start.current = null }}
        onTouchEnd={(e) => {
          if (!start.current) return
          const dx = e.changedTouches[0].clientX - start.current.clientX
          const dy = e.changedTouches[0].clientY - start.current.clientY
          start.current = null
          if (Math.abs(dx) > Math.max(40, Math.abs(dy) * 1.4)) step(dx < 0 ? 1 : -1)
        }}
      >
        {failed ? (
          <p role="status">Photo unavailable. <button onClick={() => setFailed(false)}>Retry</button></p>
        ) : (
          <img
            key={photo.file}
            className={photo.file}
            src={url}
            alt={photo.alt}
            draggable="false"
            onError={() => setFailed(true)}
          />
        )}
        <button type="button" className="photo-toggle" onClick={onClose} aria-label="Close photos" title="Close photos">
          <X size={20} />
        </button>
        {!failed && (
          <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open full photo in a new tab" title="Open full photo">
            <Expand size={17} />
          </a>
        )}
      </div>
      <div className="photo-dock">
        <div className="photo-nav">
          <button type="button" className="photo-prev" aria-label="Previous photo" onClick={() => step(-1)}>
            <ChevronLeft size={20} />
          </button>
          <span aria-live="polite" aria-atomic="true">
            {photo.title} <small>{index + 1} / {photos.length}</small>
          </span>
          <button type="button" className="photo-next" aria-label="Next photo" onClick={() => step(1)}>
            <ChevronRight size={20} />
          </button>
        </div>
        {onMatch && (
          <button type="button" className="photo-match" onClick={() => onMatch(photo)}>
            <Rotate3D size={18} /> View this angle in 3D
          </button>
        )}
      </div>
    </div>
  )
}
