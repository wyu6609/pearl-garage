import React, { useState, useEffect, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { CarFront, ClipboardList, HeartPulse, ShieldCheck, Plus, Check, AlertCircle } from 'lucide-react'
import { BASE_ODO, BASE_DATE, ANNUAL_MILES, records, dealerVisits, dealerCounts } from './data'
import { forecast, Modal, Facts } from './ui'
import { Overview, ServicePlan } from './Overview'
import { ServiceLog } from './ServiceLog'
import { Health, Coverage } from './Archive'
import { LanguageContext, LanguageMenu, useLanguage } from './language.jsx'
import { localization, validLanguage } from './localization.js'
import './style.css'
import './hostInsets.css'
import { read, persist } from './storage'
import { animationLanguage, animationRoute, garageBase, parseRoute, routePath, tourNames } from './routes.js'

const sections = [
  ['overview', 'Overview', 'Pearl', CarFront],
  ['maintenance', 'Service log', 'Service log', ClipboardList],
  ['health', 'Vehicle health', 'Health', HeartPulse],
  ['recall', 'Recall & coverage', 'Recall', ShieldCheck],
]
function viewerPath(route) {
  return routePath(route) + (new URLSearchParams(location.search).get('debug') === '1' ? '?debug=1' : '')
}
function readRoute() {
  const { route } = parseRoute(location)
  const path = routePath(route)
  // Retire old #maintenance etc. in place without adding a second Back stop.
  if (location.hash || location.pathname !== path) {
    history.replaceState(history.state, '', path + location.search)
  }
  return route
}

function today() {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

function Header({ section, add, navigate, onLanguage }) {
  const { track, t } = useLanguage()
  function link(id) {
    return {
      href: viewerPath(id),
      onClick(event) {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        navigate(id)
      },
    }
  }
  return (
    <header>
      <div className="header-inner">
        <a className="brand" {...link('overview')}>
          <span>
            <img alt="" src={garageBase + 'icons/pearl-180.png?v=white'} />
          </span>
          {t('My Garage')}
        </a>
        <nav aria-label={t('Garage')}>
          {sections.map(([id, full, short, Icon]) => (
            <a key={id} {...link(id)} aria-current={section === id ? 'page' : undefined}>
              <Icon size={22} />
              <span className="full">{t(full)}</span>
              <span className="short">{t(short)}</span>
            </a>
          ))}
        </nav>
        <div className="header-actions">
          <LanguageMenu value={track} onChange={onLanguage} label={t('Language')} />
          <button className="primary add" onClick={add} aria-label={t('Log service')}>
            <Plus size={18} strokeWidth={2.1} />
            <span>{t('Log service')}</span>
          </button>
        </div>
      </div>
    </header>
  )
}
const modalTitles = {
  next: 'Next service',
  entry: 'Log service',
  mileage: 'Update mileage',
  visits: 'Dealer visits',
  remove: 'Remove entry?',
}
function App() {
  const [route, setRoute] = useState(readRoute)
  const inspecting = route === 'exploded'
  const language = animationLanguage(route)
  const [preference, setPreference] = useState(() => validLanguage(read('language', 'en')))
  const preferredLanguage = language ?? preference
  const translations = useMemo(() => localization(preferredLanguage), [preferredLanguage])
  const { locale, t } = translations
  useEffect(() => {
    // Shared tour URLs take precedence, including on Back and Forward.
    if (language) setPreference(language)
    document.documentElement.lang = locale
    persist('language', preferredLanguage)
  }, [language, preferredLanguage, locale])
  const section = inspecting || language ? 'overview' : route
  // Only a full page load on Overview should start the intro.
  const [showIntro, setShowIntro] = useState(route === 'overview')
  const [odo, setOdo] = useState(() =>
    read('odo', { miles: BASE_ODO, date: BASE_DATE, annual: ANNUAL_MILES }),
  )
  const [custom, setCustom] = useState(() => read('custom', []))
  const [modal, open] = useState(null)
  const [toast, message] = useState('')
  const [initialId, focusRow] = useState(null)
  const [removal, selectRemoval] = useState(null)
  const [revision, refresh] = useState(0)
  const all = [...custom, ...records].sort((a, b) => b.date.localeCompare(a.date))
  const plan = forecast(odo, custom, locale)
  const close = () => open(null)
  function syncRoute() {
    const next = readRoute()
    setShowIntro(false)
    setRoute(next)
    close()
    if (next !== 'exploded' && !animationLanguage(next)) window.scrollTo(0, 0)
  }
  function navigate(next) {
    if (next !== route) {
      history.pushState({ inspectionFromGarage: next === 'exploded', tourFromGarage: !!animationLanguage(next) }, '', viewerPath(next))
    }
    syncRoute()
  }
  function changeTour(lang) {
    const next = animationRoute(lang)
    if (!language) return navigate(next)
    // Changing the narration keeps the same playback session and Back stop.
    history.replaceState(history.state, '', viewerPath(next))
    setRoute(next)
  }
  function exitTour() {
    if (history.state?.tourFromGarage) return history.back()
    history.replaceState(null, '', viewerPath('overview'))
    syncRoute()
  }
  function exitInspection(reason) {
    if (reason === 'loadError') message('Exploded view could not load. Refresh to try again.')
    if (history.state?.inspectionFromGarage) return history.back()
    // Direct links have no in-app page behind them.
    history.replaceState(null, '', viewerPath('overview'))
    syncRoute()
  }
  useEffect(() => {
    window.addEventListener('popstate', syncRoute)
    window.addEventListener('hashchange', syncRoute)
    return () => {
      window.removeEventListener('popstate', syncRoute)
      window.removeEventListener('hashchange', syncRoute)
    }
  }, [])
  useEffect(() => {
    const title = language ? t('RAV4 Hybrid 3D Tour') + ' (' + tourNames[language] + ')'
      : inspecting ? t('Exploded view') : t(sections.find(([id]) => id === section)[1])
    document.title = route === 'overview' ? 'Pearl Garage | RAV4 Hybrid' : title + ' | Pearl Garage'
  }, [route, t])
  useEffect(() => {
    if (section !== 'maintenance') focusRow(null)
  }, [section])
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => message(''), 3800)
      return () => clearTimeout(t)
    }
  }, [toast])
  function openRecord(id) {
    close()
    focusRow(id)
    refresh((v) => v + 1)
    if (section !== 'maintenance') navigate('maintenance')
  }
  function saveMileage(e) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const miles = Number(data.get('miles')),
      annual = Number(data.get('annual'))
    const next = { miles, annual, date: data.get('date') }
    const saved = persist('odo', next)
    setOdo(next)
    close()
    message(
      saved
        ? 'Mileage updated on this device'
        : 'Storage unavailable. Changes will only last for this session.',
    )
  }
  function saveEntry(e) {
    e.preventDefault()
    const fields = Object.fromEntries(new FormData(e.currentTarget))
    const { type, date, title, shop, notes } = fields
    const odoValue = fields.odo === '' ? null : Number(fields.odo)
    const entry = {
      id: Date.now(),
      custom: true,
      status: 'Owner logged',
      title: title.trim(),
      shop: shop.trim(),
      place: '',
      type,
      date,
      odo: odoValue,
      amount: fields.amount === '' ? null : Number(fields.amount),
      items: notes.trim().split('\n').filter(Boolean),
      note: 'Manually entered on this device.',
      image: type === 'Tires' ? 'tire' : type === 'Recall' ? 'hybrid' : 'oil',
    }
    const next = [entry, ...custom]
    let saved = persist('custom', next)
    setCustom(next)
    if (odoValue != null && odoValue > odo.miles && date >= odo.date) {
      const updated = { ...odo, miles: odoValue, date }
      saved = persist('odo', updated) && saved
      setOdo(updated)
    }
    openRecord(entry.id)
    message(
      saved ? 'Service saved on this device' : 'Storage unavailable. Export new records before closing.',
    )
  }
  function deleteEntry() {
    const next = custom.filter((r) => r.id !== removal)
    const saved = persist('custom', next)
    setCustom(next)
    close()
    message(
      saved ? 'Personal entry removed' : 'Storage unavailable. Change only applies to this session.',
    )
  }
  function exportLog() {
    const blob = new Blob(
      [JSON.stringify({ vehicle: 'Pearl · 2022 RAV4 Hybrid SE', mileage: odo, records: all }, null, 2)],
      { type: 'application/json' },
    )
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'pearl-maintenance.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  const edit = () => open('mileage')
  return (
    <LanguageContext.Provider value={translations}>
      <Header navigate={navigate} section={section} add={() => open('entry')} onLanguage={setPreference} />
      <main key={section}>
        {section === 'overview' && (
          <Overview
            showIntro={showIntro}
            animation={{ language, preferredLanguage, changeTour, exitTour }}
            inspecting={inspecting}
            enterInspection={() => navigate('exploded')}
            exitInspection={exitInspection}
            covered={!!modal}
            plan={plan}
            odo={odo}
            open={open}
            edit={edit}
          />
        )}
        {section === 'maintenance' && (
          <ServiceLog
            key={revision}
            records={all}
            download={exportLog}
            open={open}
            initialId={initialId}
            remove={(id) => {
              selectRemoval(id)
              open('remove')
            }}
          />
        )}
        {section === 'health' && <Health odo={odo} openRecord={openRecord} />}
        {section === 'recall' && <Coverage openRecord={openRecord} />}
      </main>
      {toast && (
        <div role="status" className="toast">
          {/^(Storage|Exploded view)/.test(toast) ? <AlertCircle size={18} /> : <Check size={18} />}
          {t(toast)}
        </div>
      )}
      {modal && (
        <Modal key={modal} title={modalTitles[modal]} close={close}>
          {modal === 'next' && <ServicePlan plan={plan} odo={odo} edit={edit} openRecord={openRecord} />}
          {modal === 'visits' && (
            <>
              <Facts
                items={[
                  ...dealerCounts,
                  ['Confirmed dealer visits', dealerVisits.length],
                  ['Personal entries', custom.length],
                ]}
              />
              <p className="muted">
                {t('Toyota Service History confirms these visits, including campaign 25TD01. The dates use years from dated records and the mileage sequence. Purchases, estimates and independent work are separate.')}
              </p>
            </>
          )}
          {modal === 'mileage' && (
            <form onSubmit={saveMileage}>
              <label>
                {t('Odometer (mi)')}
                <input
                  name="miles"
                  type="number"
                  inputMode="numeric"
                  required
                  min="0"
                  max="9999999"
                  defaultValue={odo.miles}
                />
              </label>
              <label>
                {t('Reading date')}
                <input name="date" type="date" required defaultValue={odo.date} />
              </label>
              <label>
                {t('Estimated miles per year')}
                <input
                  name="annual"
                  required
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="999999"
                  defaultValue={odo.annual}
                />
              </label>
              <p className="muted">{t('This reading updates the service forecast in this browser.')}</p>
              <button className="primary wide" type="submit">
                {t('Save mileage')}
              </button>
            </form>
          )}
          {modal === 'entry' && (
            <form onSubmit={saveEntry}>
              <label>
                {t('Service title')}
                <input name="title" required pattern=".*\S.*" maxLength={90} />
              </label>
              <label>
                {t('Shop or dealership')}
                <input name="shop" required pattern=".*\S.*" maxLength={90} />
              </label>
              <div className="fields">
                <label>
                  {t('Date')}
                  <input name="date" required type="date" defaultValue={today()} />
                </label>
                <label>
                  {t('Odometer (mi)')}
                  <input
                    type="number"
                    name="odo"
                    inputMode="numeric"
                    min="0"
                    max="9999999"
                    defaultValue={odo.miles}
                  />
                </label>
              </div>
              <div className="fields">
                <label>
                  {t('Category')}
                  <select name="type">
                    {['Maintenance', 'Tires', 'Recall', 'Bodywork', 'Plan'].map((type) => (
                      <option key={type} value={type}>{t(type)}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {t('Cost ($)')}
                  <input type="number" name="amount" min="0" step="0.01" inputMode="decimal" />
                </label>
              </div>
              <label>
                {t('Work completed')}
                <textarea name="notes" rows={3} />
              </label>
              <p className="muted">
                {t('Saved in this browser only. A newer, higher reading updates your odometer. A maintenance entry with mileage starts a new service interval.')}
              </p>
              <button className="primary wide save-record" type="submit">
                {t('Save record')}
              </button>
            </form>
          )}
          {modal === 'remove' && (
            <>
              <p>
                {t('Remove “{title}” from this browser? Your odometer will stay the same.', {
                  title: custom.find((x) => x.id === removal)?.title,
                })}
              </p>
              <div className="actions">
                <button className="secondary" onClick={close}>
                  {t('Cancel')}
                </button>
                <button className="primary remove" onClick={deleteEntry}>
                  {t('Remove entry')}
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </LanguageContext.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
