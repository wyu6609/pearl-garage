import React, { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Check, ChevronRight, Gauge, Pencil } from 'lucide-react'
import { date, fmt, Facts, Disclosure } from './ui'
import { buildName } from './builds.js'
import { paintName } from './paint.js'
import { INTERVAL } from './data'
import { PearlViewer } from './PearlViewer'
import { useLanguage } from './language.jsx'

export function Overview({ plan, odo, edit, open, covered, showIntro, inspecting, enterInspection, exitInspection, animation }) {
  const { t, locale } = useLanguage()
  const { target, remaining, estimated, progress } = plan
  const reading = fmt(odo.miles, locale)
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
          aria-label={t('Update mileage, current odometer {n} miles', { n: reading })}
        >
          <span aria-hidden="true" className="gauge">
            <Gauge size={23} />
          </span>
          <span className="summary-label">
            <strong>{reading} {t('mi')}</strong>
            <small>{t('Odometer')}</small>
          </span>
          <Pencil size={16} className="edit-mileage" />
        </button>
        <button className="service-summary" onClick={() => open('next')} aria-haspopup="dialog">
          <span aria-hidden="true" className="ring" style={{ '--progress': progress + '%' }}>
            <CalendarDays size={22} />
          </span>
          <span className="summary-label">
            <strong>{t(remaining ? 'Next service' : 'Service due')}</strong>
            <small>{remaining ? t('Est. {date}', { date: estimated }) : t('Mileage target reached')}</small>
          </span>
          <span className="summary-reading">
            <strong>{fmt(target, locale)} {t('mi')}</strong>
            <small>
              {remaining
                ? t('{n} mi left', { n: fmt(remaining, locale) })
                : odo.miles === target
                  ? t('Due now')
                  : t('{n} mi over', { n: fmt(odo.miles - target, locale) })}
            </small>
          </span>
          <ChevronRight size={20} className="summary-arrow" />
        </button>
      </div>
    </section>
  )
}

export function ServicePlan({ plan, odo, edit, openRecord }) {
  const { t, locale } = useLanguage()
  const { target, remaining, estimated, used, progress, checkpoint, last } = plan
  const distance = n => fmt(n, locale) + ' ' + t('mi')
  return (
    <>
      <p className="service-total">
        {fmt(target, locale)} <span>{t('mi')}</span>
      </p>
      <div
        className="meter"
        role="progressbar"
        aria-label={t('Service interval used')}
        aria-valuenow={Math.round(progress)}
      >
        <div style={{ width: progress + '%' }} />
      </div>
      <div className="meter-caption">
        <span>{t('{n} mi since service', { n: fmt(used, locale) })}</span>
        <b>{remaining ? t('{n} mi left', { n: fmt(remaining, locale) }) : t('Due now')}</b>
      </div>
      <Facts
        items={[
          ['Service interval', distance(INTERVAL)],
          ['Last service', date(last.date, locale) + ' · ' + distance(last.odo)],
          ['Odometer reading', date(odo.date, locale) + ' · ' + distance(odo.miles)],
          ['Six-month check-in', checkpoint],
          ['Mileage estimate', remaining ? estimated : t('Target reached')],
        ]}
      />
      <p className="muted">
        {t('The mileage estimate assumes {n} miles per year. The six-month check-in is a separate reminder. No appointment has been booked.', { n: fmt(odo.annual, locale) })}
      </p>
      <div className="actions">
        <button className="secondary" onClick={edit}>
          {t('Adjust forecast')}
        </button>
        <button className="primary" onClick={() => openRecord(last.id ?? last.date)}>
          {t('Last service')} <ChevronRight size={16} />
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
  const { t } = useLanguage()
  const { paint, sport, wheels, roof, hitch, spoiler, ditch, grille, guard } = library.current
  const finish = paintName(paint, paint.toUpperCase())
  const name = buildName(library)
  // A saved build may have the same name as a translated preset.
  const title = library.saved.some(item => item.name === name) ? name : t(name)
  const rims = sport ? '22″ Sport wheels' : wheels ? '17″ bronze wheels' : '18″ SE wheels'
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
          <strong>{t('Current build')} · {title}</strong>
          <small>{finish} · {t(rims)}</small>
        </span>
        <ChevronRight className="caret" size={18} aria-hidden="true" />
      </summary>
      <Facts items={[
        ['Gloss paint', paint.toUpperCase()],
        ['Tires', sport ? 'Continental SportContact 7 · 255/25 R22' : wheels ? 'BFGoodrich KO2' : 'Falken Wildpeak A/T Trail'],
        ['Suspension', t(sport ? 'Lowered · Air suspension' : wheels ? '2″ lift' : 'Standard')],
        (sport || wheels) && ['Wheel spacers', sport ? '2″' : '1″'],
        sport && ['Sport trim', t('Blue calipers, smoked headlights and aero kit')],
        ['Spoiler', t(spoiler ? 'Gloss-black extension' : 'Factory')],
        ditch && ['Ditch lights', t('Hood mounted')],
        grille && ['Grille lights', t('Four amber LEDs')],
        guard && ['Bull guard', t('Black tubing, skid plate, twin lamps and red shackles')],
        roofGear[roof] && ['Roof', t(roofGear[roof])],
        hitchGear[hitch] && ['Hitch', t(hitchGear[hitch])],
        hitch === 'camper' && ['Camper', t('13″ wheels · 470 lb dry · 1,000 lb gross')],
      ].filter(Boolean)} />
    </details>
  )
}

function VehicleInfo({ odo, library }) {
  const { t, locale } = useLanguage()
  return (
    <section className="vehicle-specs" tabIndex={0} aria-label={t('Specifications')}>
      <h2>{t('Vehicle details')}</h2>
      <CurrentBuild library={library} />
      <dl className="spec-readings">
        <div><dt>{t('Odometer')}</dt><dd>{fmt(odo.miles, locale)} <span>{t('mi')}</span></dd></div>
        <div><dt>{t('Recorded range')}</dt><dd>{fmt(466, locale)} <span>{t('mi')}</span></dd></div>
      </dl>
      <div className="spec-groups">
        <Disclosure title="Vehicle record" subtitle="Purchase, mileage, paint and tires">
          <Facts items={[
            ['Purchase date', date('2022-09-20', locale)],
            ['Mileage recorded', date(odo.date, locale)],
            ['Paint', t('Blizzard Pearl white')],
            ['Trim', t('Gloss-black mirrors, handles and trim')],
            ['Taillights', t('Smoked')],
            ['Tires', 'Falken Wildpeak A/T Trail · 225/60R18'],
          ]} />
        </Disclosure>
        <Disclosure title="Body and assembly" subtitle="50 Series · 5 seats · Built in Japan">
          <Facts
            items={[
              ['Model year', '2022'],
              ['Make', 'Toyota'],
              ['Model', 'RAV4'],
              ['Series', t('50 Series')],
              ['Trim', 'SE'],
              ['Vehicle type', t('Multipurpose passenger vehicle (MPV)')],
              ['Body class', t('Sport utility vehicle (SUV) / MPV')],
              ['Doors', t('5, including the liftgate')],
              ['Seats', fmt(5, locale)],
              ['Manufacturer', 'Toyota Motor Corporation'],
              ['Assembly country', t('Japan')],
              ['Curb weight', '3,805 lb'],
              [
                'GVWR class',
                <>
                  {t('Class 1C')}
                  <br />
                  {t('4,001 to 5,000 lb')}
                  <br />
                  ({t('1,814 to 2,268 kg')})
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
              ['Configuration', t('4 cylinders in line')],
              ['Gasoline engine output', '176 hp'],
              ['Primary fuel', t('Gasoline')],
              ['Hybrid type', t('Strong hybrid electric vehicle (HEV)')],
              ['Traction battery', t('Lithium-ion (Li-ion)')],
              ['Transmission', t('Electronic continuously variable transmission (e-CVT)')],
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
              ['Front airbags', t('Driver and front passenger')],
              ['Side airbags', t('Driver and front passenger')],
              ['Curtain airbags', t('All rows')],
              ['Seat cushion airbag', t('Front passenger only')],
              ['Knee airbag', t('Driver only')],
              ['Seat belts', t('Manual at all seats')],
            ]}
          />
        </Disclosure>
        <Disclosure title="Standard equipment" subtitle="Safety, driver assistance and convenience">
          <ul className="equipment-list">
            {standardEquipment.map((item) => (
              <li key={item}>
                <Check size={16} aria-hidden="true" />
                {t(item)}
              </li>
            ))}
          </ul>
        </Disclosure>
      </div>
      <p className="muted">
        {t('Specifications and mileage come from the owner. Range is a saved dashboard reading.')}
      </p>
    </section>
  )
}
