import React, { useEffect, useState } from 'react'
import { CalendarDays, Check, ChevronRight, Info, Gauge, Pencil } from 'lucide-react'
import { date, fmt, Photo, Facts, Disclosure } from './ui'
import { INTERVAL } from './data'
import { PearlViewer } from './PearlViewer'

const introKey = 'pearl-intro-v1'
let visited = false
function firstVisit() {
  if (visited || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  try {
    return !sessionStorage.getItem(introKey)
  } catch {
    return true
  }
}

export function Overview({ plan, odo, edit, open, covered }) {
  const { target, remaining, estimated, progress } = plan
  const [intro, setIntro] = useState(firstVisit)
  const [started] = useState(() => performance.now())
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    visited = true
    try {
      sessionStorage.setItem(introKey, '1')
    } catch {
      // In private browsing the in-memory flag still covers route changes.
    }
  }, [])
  useEffect(() => {
    if (!intro) return
    // Allow a short read, then reveal the first rendered frame. Don't let a
    // slow connection hold up access to mileage or the service forecast.
    const remaining = (loaded ? 580 : 1850) - (performance.now() - started)
    const done = setTimeout(() => setIntro(false), Math.max(0, remaining))
    return () => clearTimeout(done)
  }, [intro, loaded, started])
  const skip = intro ? () => setIntro(false) : undefined
  return (
    <section
      className="overview"
      data-intro={intro}
      onPointerDownCapture={skip}
      onFocusCapture={skip}
    >
      <div className="showroom">
        <div className="vehicle-heading">
          <h1>
            Pearl
            <button
              className="vehicle-info icon-btn"
              aria-label="Vehicle details"
              onClick={() => open('vehicle')}
            >
              <Info size={19} />
            </button>
          </h1>
          <p>2022 Toyota RAV4 Hybrid SE AWD</p>
        </div>
        <PearlViewer covered={covered} onLoaded={setLoaded} />
      </div>
      <div className="garage-summary">
        <button
          className="odometer"
          onClick={edit}
          aria-label={'Update mileage, current odometer ' + fmt(odo.miles) + ' miles'}
        >
          <span aria-hidden="true" className="gauge">
            <Gauge size={23} />
          </span>
          <span className="summary-label">
            <strong>{fmt(odo.miles)} mi</strong>
            <small>Odometer</small>
          </span>
          <Pencil size={16} className="edit-mileage" />
        </button>
        <button className="service-summary" onClick={() => open('next')} aria-haspopup="dialog">
          <span aria-hidden="true" className="ring" style={{ '--progress': progress + '%' }}>
            <CalendarDays size={22} />
          </span>
          <span className="summary-label">
            <strong>{remaining ? 'Next service' : 'Service due'}</strong>
            <small>{remaining ? 'Est. ' + estimated : 'Mileage target reached'}</small>
          </span>
          <span className="summary-reading">
            <strong>{fmt(target)} mi</strong>
            <small>
              {remaining
                ? fmt(remaining) + ' mi left'
                : odo.miles === target
                  ? 'Due now'
                  : fmt(odo.miles - target) + ' mi over'}
            </small>
          </span>
          <ChevronRight size={20} className="summary-arrow" />
        </button>
      </div>
    </section>
  )
}

export function ServicePlan({ plan, odo, edit, openRecord }) {
  const { target, remaining, estimated, used, progress, checkpoint, last } = plan
  return (
    <>
      <p className="service-total">
        {fmt(target)} <span>mi</span>
      </p>
      <div
        className="meter"
        role="progressbar"
        aria-label="Service interval used"
        aria-valuenow={Math.round(progress)}
      >
        <div style={{ width: progress + '%' }} />
      </div>
      <div className="meter-caption">
        <span>{fmt(used)} mi since service</span>
        <b>{remaining ? fmt(remaining) + ' mi left' : 'Due now'}</b>
      </div>
      <Facts
        items={[
          ['Service interval', fmt(INTERVAL) + ' mi'],
          ['Last service', date(last.date) + ' · ' + fmt(last.odo) + ' mi'],
          ['Odometer reading', date(odo.date) + ' · ' + fmt(odo.miles) + ' mi'],
          ['Six-month check-in', checkpoint],
          ['Mileage estimate', remaining ? estimated : 'Target reached'],
        ]}
      />
      <p className="muted">
        The mileage estimate assumes {fmt(odo.annual)} miles per year. The six-month check-in is a
        separate reminder. No appointment has been booked.
      </p>
      <div className="actions">
        <button className="secondary" onClick={edit}>
          Adjust forecast
        </button>
        <button className="primary" onClick={() => openRecord(last.id ?? last.date)}>
          Last service <ChevronRight size={16} />
        </button>
      </div>
    </>
  )
}

const standardEquipment = [
  'Anti-lock braking system (ABS)',
  'Electronic stability control (ESC)',
  'Traction control',
  'Forward collision warning',
  'Pedestrian automatic emergency braking',
  'Lane departure warning',
  'Lane keep assist',
  'Adaptive cruise control',
  'Blind spot monitoring',
  'Rear cross-traffic alert',
  'Rear visibility system',
  'Daytime running lights',
  'Keyless ignition',
]

export function VehicleInfo({ odo, edit }) {
  return (
    <section className="vehicle-specs">
      <Photo name="pearl" className="vehicle-photo" alt="Pearl, a white RAV4 with black wheels" />
      <h3>2022 Toyota RAV4 Hybrid SE AWD</h3>
      <p className="spec-finish">
        Blizzard Pearl white · Gloss-black mirrors, handles and trim · Smoked taillights
      </p>
      <Facts
        items={[
          ['Odometer', fmt(odo.miles) + ' mi · ' + date(odo.date)],
          ['Recorded fuel range', '466 mi'],
          ['Purchase date', 'Sep 20, 2022'],
          ['Tires', 'Falken Wildpeak A/T Trail · 225/60R18'],
        ]}
      />
      <div className="spec-groups">
        <Disclosure title="Body and build" subtitle="50 Series · 5 seats · Built in Japan">
          <Facts
            items={[
              ['Model year', '2022'],
              ['Make', 'Toyota'],
              ['Model', 'RAV4'],
              ['Series', '50 Series'],
              ['Trim', 'SE'],
              ['Vehicle type', 'Multipurpose passenger vehicle (MPV)'],
              ['Body class', 'Sport utility vehicle (SUV) / MPV'],
              ['Doors', '5, including the liftgate'],
              ['Seats', '5'],
              ['Manufacturer', 'Toyota Motor Corporation'],
              ['Assembly country', 'Japan'],
              ['Curb weight', '3,805 lb'],
              [
                'GVWR class',
                <>
                  Class 1C
                  <br />
                  4,001 to 5,000 lb
                  <br />
                  (1,814 to 2,268 kg)
                </>,
              ],
            ]}
          />
        </Disclosure>
        <Disclosure title="Hybrid powertrain" subtitle="2.50 L inline-four · e-CVT · AWD">
          <Facts
            items={[
              ['Engine model', 'A25A-FXS'],
              ['Motor codes', '3NM + 4NM (Li)'],
              ['Displacement', '2.50 L'],
              ['Configuration', '4 cylinders in line'],
              ['Gasoline engine output', '176 hp'],
              ['Primary fuel', 'Gasoline'],
              ['Hybrid type', 'Strong hybrid electric vehicle (HEV)'],
              ['Traction battery', 'Lithium-ion (Li-ion)'],
              ['Transmission', 'Electronic continuously variable transmission (e‑CVT)'],
              ['Drive type', 'AWD (4WD / 4×4)'],
            ]}
          />
        </Disclosure>
        <Disclosure
          title="Airbags and seat belts"
          subtitle="Front, side, curtain, cushion and knee airbags"
        >
          <Facts
            items={[
              ['Front airbags', 'Driver and front passenger'],
              ['Side airbags', 'Driver and front passenger'],
              ['Curtain airbags', 'All rows'],
              ['Seat cushion airbag', 'Front passenger only'],
              ['Knee airbag', 'Driver only'],
              ['Seat belts', 'Manual at all seats'],
            ]}
          />
        </Disclosure>
        <Disclosure title="Standard equipment" subtitle="Safety, driver assistance and convenience">
          <ul className="equipment-list">
            {standardEquipment.map((item) => (
              <li key={item}>
                <Check size={16} aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </Disclosure>
      </div>
      <p className="muted">
        The owner provided the specifications and mileage. The range comes from a saved screenshot.
        The dashboard has no live connection to Pearl.
      </p>
      <button className="primary wide" onClick={edit}>
        Update mileage
      </button>
    </section>
  )
}
