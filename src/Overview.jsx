import React from 'react'
import { CalendarDays, ChevronRight, Info, Gauge, Pencil } from 'lucide-react'
import { date, fmt, Photo, Facts } from './ui'
import { INTERVAL } from './data'

export function Overview({ plan, odo, edit, open }) {
  const { target, remaining, estimated, progress } = plan
  return (
    <section className="overview">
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
      <button
        className="car-stage"
        aria-label="Open Pearl’s 360° view"
        aria-haspopup="dialog"
        onClick={() => open('viewer')}
      >
        <Photo
          name="pearl"
          alt="Pearl, a white Toyota RAV4 Hybrid with black wheels"
          className="hero-car"
        />
        <span className="orbit-hint" aria-hidden="true">
          360°
          <svg
            width="37"
            height="12"
            viewBox="0 0 37 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5.3 1.6C-4.2 5.1 3.6 9 18.5 9s22.7-3.9 13.2-7.4M14.8 6.3 19 9l-4.6 2.3" />
          </svg>
        </span>
      </button>
      <button
        className="odometer"
        onClick={edit}
        aria-label={'Update mileage, current odometer ' + fmt(odo.miles) + ' miles'}
      >
        <Gauge size={20} />
        <span>Odometer</span>
        <strong>{fmt(odo.miles)} mi</strong>
        <Pencil size={15} />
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

export function VehicleInfo({ odo, edit }) {
  return (
    <>
      <Photo name="pearl" className="vehicle-photo" alt="Pearl" />
      <Facts
        items={[
          ['Model', '2022 RAV4 Hybrid SE AWD'],
          ['Finish', 'Blizzard Pearl white'],
          ['Trim', 'Gloss black mirrors and chrome delete'],
          ['Tires', 'Falken Wildpeak A/T Trail · 225/60R18'],
          ['Odometer', fmt(odo.miles) + ' mi · ' + date(odo.date)],
          ['Purchase date', 'Sep 20, 2022'],
          ['Recorded fuel range', '466 mi'],
        ]}
      />
      <p className="muted">
        Mileage is owner-reported. The range is from a saved vehicle screenshot. This dashboard has no
        live connection to the car.
      </p>
      <button className="primary wide" onClick={edit}>
        Update mileage
      </button>
    </>
  )
}
