import React, { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Download,
  Search,
  SlidersHorizontal,
  X,
  Info,
} from 'lucide-react'
import { date, fmt, recordId, money, Photo, Facts } from './ui'
import { details } from './recordDetails'
import { dealerVisits } from './data'
import { useLanguage } from './language.jsx'

const titles = {
  '2026-10-14': 'Oil, rotation & plan',
  '2026-01-30': 'Front bumper repair',
  '2025-11-24': 'Oil & tire rotation',
  '2025-10-15': 'Cablegate · 25TD01',
  '2025-07-13': 'Dent removal',
  '2024-12-19': 'Dealer visit',
  '2024-09-19': 'Falken A/T Trail tires',
  '2024-08-02': 'Dealer visit',
  '2024-03-14': 'Service Care visit',
  '2024-03-12': 'Prepaid service plan',
  '2024-01-02': '25K ToyotaCare visit',
  '2023-10-20': '20K oil service',
  '2023-07-14': 'Dealer visit',
  '2023-07-08': '15K tire rotation',
}
const shortShop = (s) => (s === 'Team Toyota of Glen Mills' ? 'Toyota Glen Mills' : s)
const titleOf = (r) => (r.custom ? r.title : titles[r.date] || r.title)
const detailOf = (r) =>
  r.custom
    ? { work: r.items, notes: ['Saved on this device.'], costLabel: 'Entered cost' }
    : details[r.date]
const columns = [
  ['date', 'Date'],
  ['title', 'Service'],
  ['shop', 'Shop'],
  ['odo', 'Mileage'],
  ['amount', 'Amount'],
  ['status', 'Status'],
]
const serviceTypes = ['Maintenance', 'Tires', 'Recall', 'Bodywork', 'Plan', 'Purchase']
const flags = ['Inferred', 'Unconfirmed', 'Estimate only', 'Quote only']
const shortStatus = (s) =>
  ({
    'Confirmed visit': 'Visit confirmed',
    'Owner logged': 'Personal',
    'Estimate only': 'Estimate',
    'Quote only': 'Quote',
  })[s] || s
function sortValue(r, k) {
  if (k === 'title') return titleOf(r)
  if (k === 'amount') return r.amount ?? r.approvedAmount
  if (k === 'odo') return r.odo ?? r.estimatedOdo
  return r[k]
}
function compare(a, b, k, dir) {
  const x = sortValue(a, k),
    y = sortValue(b, k)
  if (x == null || y == null) return x == null && y == null ? 0 : x == null ? 1 : -1
  return dir * (typeof x === 'number' ? x - y : x.localeCompare(y))
}
const showCost = (r) => r.custom || r.type !== 'Purchase'
function Amount({ r }) {
  const { t, locale } = useLanguage()
  if (!showCost(r)) return null
  if (r.approvedAmount != null)
    return (
      <span className="approx">
        {money(r.approvedAmount, locale)}
        <small>{t('Pre-approved')}</small>
      </span>
    )
  return money(r.amount, locale, t('Unknown'))
}
function Mileage({ r }) {
  const { t, locale } = useLanguage()
  if (r.odo != null)
    return (
      <>
        {fmt(r.odo, locale)}
        <span className="mi-unit"> {t('mi')}</span>
      </>
    )
  if (r.estimatedOdo != null)
    return (
      <span className="approx">
        ~{fmt(r.estimatedOdo, locale)}
        <small>{t('Est. mi')}</small>
      </span>
    )
  return <span className="unknown">{t('Unknown')}</span>
}
function RecordDetails({ r, remove }) {
  const { t, locale } = useLanguage()
  const detail = detailOf(r)
  return (
    <div className="record-detail">
      <div className="detail-text">
        <div className="record-context">
          {date(r.date, locale)} · {r.shop}
          {r.place ? ' · ' + r.place : ''}
        </div>
        <h3>{r.title}</h3>
        {detail.summary && <p>{detail.summary}</p>}
        {detail.work.length > 0 && (
          <ul>
            {detail.work.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="bill">
        {!r.custom && r.type !== 'Bodywork' && <Photo name={r.image} />}
        <Facts
          items={[
            [
              'Mileage',
              r.odo != null
                ? fmt(r.odo, locale) + ' ' + t('mi')
                : r.estimatedOdo != null
                  ? t('{n} mi (est.)', { n: fmt(r.estimatedOdo, locale) })
                  : t('Unknown'),
            ],
            ...(r.odoBounds
              ? [['Possible range', r.odoBounds.map((n) => fmt(n, locale)).join('–') + ' ' + t('mi')]]
              : []),
            ...(detail.breakdown || []),
            ...(r.approvedAmount != null ? [['Pre-approved', money(r.approvedAmount, locale)]] : []),
            ...(showCost(r)
              ? [
                  [
                    detail.costLabel || (r.custom ? 'Amount' : 'Final payment'),
                    r.amount == null && !r.custom
                      ? t('Unverified')
                      : money(r.amount, locale, t('Unknown')),
                  ],
                ]
              : []),
          ]}
        />
      </div>
      <div className="evidence">
        <strong>{t(r.status)}</strong>
        {r.odoSource && <p>{t('Mileage from {source}.', { source: r.odoSource })}</p>}
        {detail.notes.map((n, i) => (
          <p key={i}>{r.custom ? t(n) : n}</p>
        ))}
        {r.custom && (
          <button className="text-link danger" onClick={() => remove(r.id)}>
            {t('Remove personal entry')}
          </button>
        )}
      </div>
    </div>
  )
}

export function ServiceLog({ records, remove, download, open, initialId }) {
  const { t, locale } = useLanguage()
  const monthDay = new Intl.DateTimeFormat(locale, {
    month: locale.startsWith('en') ? 'short' : 'numeric',
    day: 'numeric',
  })
  const displayYear = (value) => Number(value).toLocaleString(locale, { useGrouping: false })
  const [active, setActive] = useState(initialId)
  const [q, search] = useState('')
  const [filter, setFilter] = useState('All')
  const [year, setYear] = useState('All')
  const [shop, setShop] = useState('All')
  const [showFilters, toggle] = useState(false)
  const [sorting, sort] = useState({ key: 'date', dir: -1 })
  const years = Array.from(new Set(records.map((r) => r.date.slice(0, 4))))
    .sort()
    .reverse()
  const shops = Array.from(new Set(records.map((r) => r.shop))).sort()
  const count = [shop, year, filter].filter((v) => v !== 'All').length
  const list = records
    .filter((r) => {
      if (
        (filter !== 'All' && filter !== r.type) ||
        (year !== 'All' && !r.date.startsWith(year)) ||
        (shop !== 'All' && shop !== r.shop)
      )
        return false
      const text = [
        r.date,
        date(r.date),
        date(r.date, locale),
        r.shop,
        shortShop(r.shop),
        r.place,
        r.type,
        t(r.type),
        r.title,
        titleOf(r),
        r.status,
        t(r.status),
        t(shortStatus(r.status)),
        r.odo,
        r.odo != null ? fmt(r.odo) : '',
        r.odo != null ? fmt(r.odo, locale) : '',
        r.odoSource,
        r.estimatedOdo,
        r.estimatedOdo != null ? fmt(r.estimatedOdo) : '',
        r.estimatedOdo != null ? fmt(r.estimatedOdo, locale) : '',
        r.note,
        r.amount,
        r.approvedAmount,
        ...r.items,
        JSON.stringify(detailOf(r)),
      ]
        .join(' ')
        .toLowerCase()
      return q
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((word) => text.includes(word))
    })
    .sort((a, b) => compare(a, b, sorting.key, sorting.dir))
  const reset = () => {
    setFilter('All')
    setShop('All')
    setYear('All')
    search('')
  }
  const changeSort = (k) =>
    sort({
      key: k,
      dir: sorting.key === k ? -sorting.dir : ['amount', 'date', 'odo'].includes(k) ? -1 : 1,
    })
  React.useLayoutEffect(() => {
    if (active == null) return
    const row = document.getElementById('row-' + active)
    if (!row) return
    const { top, bottom } = row.getBoundingClientRect()
    const header = row.closest('table').tHead.getBoundingClientRect()
    if (top < header.bottom - 1 || bottom > window.innerHeight - 220)
      row.scrollIntoView({ block: 'start' })
  }, [active])
  return (
    <section className="subpage log-page">
      <div className="page-title">
        <div>
          <h1>{t('Service log')}</h1>
          <button className="counts" onClick={() => open('visits')}>
            {t('{records} records · {visits} dealer visits', {
              records: fmt(records.length, locale),
              visits: fmt(dealerVisits.length, locale),
            })} <Info size={15} />
          </button>
        </div>
        <button className="secondary export" onClick={download} aria-label={t('Export log')}>
          <Download size={17} />
          <span>{t('Export')}</span>
        </button>
      </div>
      <div className="tool-row">
        <div className="search">
          <Search size={18} />
          <input
            type="search"
            value={q}
            placeholder={t('Search records')}
            aria-label={t('Search records')}
            onChange={(e) => search(e.target.value)}
          />
          {q && (
            <button aria-label={t('Clear search')} className="icon-btn" onClick={() => search('')}>
              <X size={18} />
            </button>
          )}
        </div>
        <button
          className={'secondary filters-button' + (count ? ' has-filters' : '')}
          onClick={() => toggle(!showFilters)}
          aria-expanded={showFilters}
          aria-controls="log-filters"
        >
          <SlidersHorizontal size={17} />
          {t('Filters')}{count > 0 ? ' (' + fmt(count, locale) + ')' : ''}
        </button>
        <div className={'log-filters' + (showFilters ? ' shown' : '')} id="log-filters">
          <select
            aria-label={t('Service category')}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="All">{t('All services')}</option>
            {serviceTypes.map((type) => (
              <option key={type} value={type}>{t(type)}</option>
            ))}
          </select>
          <select aria-label={t('Shop')} value={shop} onChange={(e) => setShop(e.target.value)}>
            <option value="All">{t('All shops')}</option>
            {shops.map((s) => (
              <option key={s} value={s}>
                {shortShop(s)}
              </option>
            ))}
          </select>
          <select aria-label={t('Filter year')} value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="All">{t('All years')}</option>
            {years.map((value) => (
              <option key={value} value={value}>{displayYear(value)}</option>
            ))}
          </select>
        </div>
      </div>
      {(count > 0 || q) && (
        <div className="results">
          <span role="status">
            {t(list.length === 1 ? '{n} record found' : '{n} records found', {
              n: fmt(list.length, locale),
            })}
          </span>
          <button onClick={reset} className="text-link">
            {t('Clear filters')}
          </button>
        </div>
      )}
      <div className="table-wrap">
        <table aria-label={t('Service history')}>
          <colgroup>
            {columns.map(([k]) => (
              <col className={'col-' + k} key={k} />
            ))}
            <col className="col-toggle" />
          </colgroup>
          <thead>
            <tr>
              {columns.map(([k, name]) => {
                const selected = sorting.key === k
                const Direction = sorting.dir < 0 ? ArrowDown : ArrowUp
                return (
                  <th
                    key={k}
                    scope="col"
                    className={'col-' + k}
                    aria-sort={selected ? (sorting.dir === 1 ? 'ascending' : 'descending') : 'none'}
                  >
                    <button onClick={() => changeSort(k)}>
                      {t(name)}
                      {selected && <Direction size={14} />}
                    </button>
                  </th>
                )
              })}
              <th className="col-toggle" aria-label={t('Details')} />
            </tr>
          </thead>
          {list.map((r) => {
            const id = recordId(r),
              expanded = id === active
            const flag = flags.includes(r.status)
            const toggleRecord = () => setActive(expanded ? null : id)
            return (
              <tbody key={id} className={'record' + (expanded ? ' expanded' : '')}>
                <tr className="record-head" id={'row-' + id} onClick={toggleRecord}>
                  <td className="col-date">
                    <time dateTime={r.date} aria-label={date(r.date, locale)}>
                      <span>{monthDay.format(new Date(r.date + 'T12:00:00'))}</span>
                      <span className="year">{displayYear(r.date.slice(0, 4))}</span>
                    </time>
                  </td>
                  <th scope="row" className="col-title">
                    <button
                      className="row-trigger"
                      aria-label={t('{title}, {date}, details', { title: titleOf(r), date: date(r.date, locale) })}
                      aria-expanded={expanded}
                      aria-controls={expanded ? 'detail-' + id : undefined}
                    >
                      {titleOf(r)}
                    </button>
                    <span className="compact-shop">{shortShop(r.shop)}</span>
                    {flag && <span className="compact-flag">{t(shortStatus(r.status))}</span>}
                  </th>
                  <td className="col-shop">{r.shop}</td>
                  <td className="col-odo">
                    <Mileage r={r} />
                  </td>
                  <td
                    className={
                      'col-amount' + (r.amount == null && r.approvedAmount == null ? ' unknown' : '')
                    }
                  >
                    <Amount r={r} />
                  </td>
                  <td className="col-status">
                    <span className={'table-status ' + (flag ? 'warning' : '')}>
                      {t(shortStatus(r.status))}
                    </span>
                  </td>
                  <td className="col-toggle">
                    <ChevronDown aria-hidden="true" size={17} />
                  </td>
                </tr>
                {expanded && (
                  <tr id={'detail-' + id}>
                    <td colSpan={7}>
                      <RecordDetails r={r} remove={remove} />
                    </td>
                  </tr>
                )}
              </tbody>
            )
          })}
        </table>
        {list.length === 0 && <div className="empty">{t('No records match your search.')}</div>}
      </div>
    </section>
  )
}
