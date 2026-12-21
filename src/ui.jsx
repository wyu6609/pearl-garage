import { garageBase } from './routes.js'
import React, { useRef, useEffect } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { INTERVAL, LAST_ODO, LAST_SERVICE, records } from './data'
export const fmt = (n) => Math.round(n).toLocaleString('en-US')
export const money = (n) =>
  n == null
    ? 'Unknown'
    : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n)
export const date = (d) =>
  new Date(d + 'T12:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
export const recordId = (r) => r.id ?? r.date
export const recall = records.find((r) => r.type === 'Recall')
export function forecast(odo, custom) {
  const recent = custom
    .filter((x) => x.type === 'Maintenance' && Number.isFinite(x.odo) && x.date > LAST_SERVICE)
    .sort((a, b) => b.date.localeCompare(a.date) || b.odo - a.odo)[0]
  const last = recent || { odo: LAST_ODO, date: LAST_SERVICE }
  const target = last.odo + INTERVAL
  const remaining = Math.max(0, target - odo.miles)
  const used = Math.max(0, odo.miles - last.odo)
  const progress = Math.min(100, (used / INTERVAL) * 100)
  const projection = new Date(odo.date + 'T12:00:00')
  projection.setDate(projection.getDate() + Math.ceil((remaining / Math.max(1, odo.annual)) * 365))
  const checkpoint = new Date(last.date + 'T12:00:00')
  const day = checkpoint.getDate()
  checkpoint.setDate(1)
  checkpoint.setMonth(checkpoint.getMonth() + 6)
  checkpoint.setDate(
    Math.min(day, new Date(checkpoint.getFullYear(), checkpoint.getMonth() + 1, 0).getDate()),
  )
  const label = (dt) =>
    dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  return {
    target,
    remaining,
    progress,
    used,
    last,
    estimated: label(projection),
    checkpoint: label(checkpoint),
  }
}
export function Photo({ name, alt = '', className = '' }) {
  return (
    <img className={className} src={garageBase + 'images/' + name + '.webp'} alt={alt} />
  )
}
export function Facts({ items }) {
  return (
    <dl className="facts">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Modal({ title, close, children, className }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
      dialog.close()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={className}
      onCancel={close}
      aria-labelledby="modal-heading"
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="sheet">
        <div className="sheet-heading">
          <h2 id="modal-heading">{title}</h2>
          <button className="icon-btn" aria-label="Close" onClick={close}>
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Disclosure({ title, subtitle, image, status, children }) {
  return (
    <details className="disclosure">
      <summary>
        {image && <Photo name={image} />}
        <span className="disclosure-title">
          <strong>{title}</strong>
          {subtitle && <small>{subtitle}</small>}
        </span>
        {status && (
          <span
            className={
              'status ' +
              (['Completed', 'Logged'].includes(status)
                ? 'success'
                : status === 'Follow up'
                  ? 'warning'
                  : '')
            }
          >
            {status}
          </span>
        )}
        <ChevronRight className="caret" size={18} />
      </summary>
      <div className="disclosure-content">{children}</div>
    </details>
  )
}
