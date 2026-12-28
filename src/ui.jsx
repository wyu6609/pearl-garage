import { garageBase } from './routes.js'
import React, { useRef, useEffect } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { INTERVAL, LAST_ODO, LAST_SERVICE, records } from './data'
import { useLanguage } from './language.jsx'

// fmt is also used as an Array.map callback, which passes the index second.
export const fmt = (n, locale = 'en-US') =>
  Math.round(n).toLocaleString(typeof locale === 'string' ? locale : 'en-US')
export const money = (n, locale = 'en-US', unknown = 'Unknown') =>
  n == null
    ? unknown
    : new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(n)
const dayLabel = (dt, locale) =>
  dt.toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' })
export const date = (d, locale = 'en-US') => dayLabel(new Date(d + 'T12:00:00'), locale)
export const recordId = (r) => r.id ?? r.date
export const recall = records.find((r) => r.type === 'Recall')
export function forecast(odo, custom, locale = 'en-US') {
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
  return {
    target,
    remaining,
    progress,
    used,
    last,
    estimated: dayLabel(projection, locale),
    checkpoint: dayLabel(checkpoint, locale),
  }
}
export function Photo({ name, alt = '', className = '' }) {
  return (
    <img className={className} src={garageBase + 'images/' + name + '.webp'} alt={alt} />
  )
}
export function Facts({ items }) {
  const { t } = useLanguage()
  return (
    <dl className="facts">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{typeof label === 'string' ? t(label) : label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
export function Modal({ title, close, children, className }) {
  const { t } = useLanguage()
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
          <h2 id="modal-heading">{typeof title === 'string' ? t(title) : title}</h2>
          <button className="icon-btn" aria-label={t('Close')} onClick={close}>
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Disclosure({ title, subtitle, image, status, children }) {
  const { t } = useLanguage()
  return (
    <details className="disclosure">
      <summary>
        {image && <Photo name={image} />}
        <span className="disclosure-title">
          <strong>{typeof title === 'string' ? t(title) : title}</strong>
          {subtitle && <small>{typeof subtitle === 'string' ? t(subtitle) : subtitle}</small>}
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
            {typeof status === 'string' ? t(status) : status}
          </span>
        )}
        <ChevronRight className="caret" size={18} />
      </summary>
      <div className="disclosure-content">{children}</div>
    </details>
  )
}
