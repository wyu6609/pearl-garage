import React, { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Check, ChevronRight, Gauge, Pencil } from 'lucide-react'
import { date, fmt, Facts, Disclosure } from './ui'
import { buildName } from './builds.js'
import { paintName } from './paint.js'
import { INTERVAL } from './data'
import { PearlViewer } from './PearlViewer'

export function Overview({ plan, odo, edit, open, covered, showIntro, inspecting, enterInspection, exitInspection, animation }) {
  const { target, remaining, estimated, progress } = plan
  const [intro, setIntro] = useState(
    () => showIntro && !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const dismiss = useCallback(() => setIntro(false), [])
  useEffect(() => {
    if (!intro) return
    // A change in motion preference also dismisses an intro already in progress.
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    motion.addEventListener('change', dismiss)
    return () => motion.removeEventListener('change', dismiss)
  }, [intro, dismiss])
  const skip = intro ? dismiss : undefined
  return (
    <section
      className="overview"
      data-intro={intro && !inspecting}
      onPointerDownCapture={skip}
      onFocusCapture={skip}
    >
      <div className="showroom">
        <PearlViewer
          animation={animation}
          intro={intro && !inspecting}
          onLoaded={dismiss}
          inspecting={inspecting}
          enterInspection={enterInspection}
          exitInspection={exitInspection}
          covered={covered}
          renderDetails={(library) => <VehicleInfo odo={odo} library={library} />}
        />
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

function CurrentBuild({ library }) {
  const { paint, sport, wheels, roof, hitch, spoiler, ditch, grille, guard } = library.current
  const finish = paintName(paint, paint.toUpperCase())
  const rims = sport ? '22″ Sport' : wheels ? '17″ bronze' : '18″ SE'
  const roofGear = { rack: 'Prinsu rack with camp gear', box: 'Roof box', tent: 'Roof tent on Prinsu rack' }
  const hitchGear = {
    bikes: 'Yakima RidgeBack 2', spare: 'Swing-away spare',
    trailer: 'U-Haul 5×8 trailer', camper: 'Road Toad Abode camper',
  }
  return (
    <details className="spec-build disclosure">
      <summary>
        <span className="paint-finish" style={{ '--paint': paint }} aria-hidden="true" />
        <span className="disclosure-title">
          <strong>Current build · {buildName(library)}</strong>
          <small>{finish} · {rims} wheels</small>
        </span>
        <ChevronRight className="caret" size={18} aria-hidden="true" />
      </summary>
      <Facts items={[
        ['Gloss paint', paint.toUpperCase()],
        ['Tires', sport ? 'Continental SportContact 7 · 255/25 R22' : wheels ? 'BFGoodrich KO2' : 'Falken Wildpeak A/T Trail'],
        ['Suspension', sport ? 'Lowered · Air suspension' : wheels ? '2″ lift' : 'Standard'],
        (sport || wheels) && ['Wheel spacers', sport ? '2″' : '1″'],
        sport && ['Sport trim', 'Blue calipers, smoked headlights and aero kit'],
        ['Spoiler', spoiler ? 'Gloss-black extension' : 'Factory'],
        ditch && ['Ditch lights', 'Hood mounted'],
        grille && ['Grille lights', 'Four amber LEDs'],
        guard && ['Bull guard', 'Black tubing, skid plate, twin lamps and red shackles'],
        roofGear[roof] && ['Roof', roofGear[roof]],
        hitchGear[hitch] && ['Hitch', hitchGear[hitch]],
        hitch === 'camper' && ['Camper', '13″ wheels · 470 lb dry · 1,000 lb gross'],
      ].filter(Boolean)} />
    </details>
  )
}

function VehicleInfo({ odo, library }) {
  return (
    <section className="vehicle-specs" tabIndex={0} aria-label="Specifications">
      <h2>Vehicle details</h2>
      <CurrentBuild library={library} />
      <dl className="spec-readings">
        <div><dt>Odometer</dt><dd>{fmt(odo.miles)} <span>mi</span></dd></div>
        <div><dt>Recorded range</dt><dd>466 <span>mi</span></dd></div>
      </dl>
      <div className="spec-groups">
        <Disclosure title="Vehicle record" subtitle="Purchase, mileage, paint and tires">
          <Facts items={[
            ['Purchase date', 'Sep 20, 2022'],
            ['Mileage recorded', date(odo.date)],
            ['Paint', 'Blizzard Pearl white'],
            ['Trim', 'Gloss-black mirrors, handles and trim'],
            ['Taillights', 'Smoked'],
            ['Tires', 'Falken Wildpeak A/T Trail · 225/60R18'],
          ]} />
        </Disclosure>
        <Disclosure title="Body and assembly" subtitle="50 Series · 5 seats · Built in Japan">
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
        <Disclosure title="Hybrid powertrain" subtitle="2.5 L inline-four · e-CVT · AWD">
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
        Specifications and mileage come from the owner. Range is a saved dashboard reading.
      </p>
    </section>
  )
}
