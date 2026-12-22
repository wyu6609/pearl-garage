import React, { useEffect, useRef, useState } from 'react'
import {
  Bike, BookmarkPlus, Check, ChevronRight, CookingPot, Disc3, DoorOpen, Ellipsis, Gauge, Grid3X3, Lightbulb,
  MountainSnow, Pause, RotateCw, SkipForward, SunMedium, Tent, Wind, X, Warehouse,
} from 'lucide-react'
import { buildName, buildPresets, sameBuild, towable } from './builds.js'
import { BuildProfile, CamperIcon } from './BuildProfile.jsx'
import { attachTraySwipe } from './buildTray.js'
import { PaintPanel } from './PaintPanel.jsx'
import { ORIGINAL_PAINT, paintName } from './paint.js'
import { RoofBoxButton } from './RoofBoxButton.jsx'
import './buildPanel.css'
import './paintPanel.css'

function GrilleIcon({ size, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeLinejoin="round" strokeLinecap="round" {...props}>
      <path d="M2 7.5 5 5h14l3 2.5 1 6-4 4H5l-4-4zM6 14h12" />
      <circle cx="12" cy="9.5" r="1.5" />
      <path d="M4.6 9.5h.5m2.3 0h.5m8.2 0h.5m2.3 0h.5" stroke="#d87500" />
    </svg>
  )
}

function GuardIcon({ size, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeLinejoin="round" strokeLinecap="round" {...props}>
      <path d="m1 12 3 2h16l3-2M4 14l2.5-7h11l2.5 7M7 14v3l2 2h6l2-2v-3M11 16.5h2" />
      <path d="M8 10.5h1.5m5 0H16" />
    </svg>
  )
}

const packages = [
  ['sport', 'Sport', Gauge, 'Air suspension, 22-inch gloss black wheels, 2-inch spacers, Continental tires, blue calipers, aero and smoked headlights'],
  ['spoiler', 'Spoiler', Wind, 'Fit the gloss-black roof spoiler above the liftgate'],
  ['ditch', 'Ditch lights', SunMedium, 'Two adjustable LED pods on hood brackets'],
  ['wheels', 'Wheels + lift', MountainSnow, 'BFGoodrich KO2 tires, 2-inch lift and four 1-inch spacers'],
  ['carrier', 'Hitch spare', Disc3, 'Swing-away 2-inch hitch mount with KO2 spare and hub camera'],
  ['roof', 'Prinsu rack', Grid3X3, 'Prinsu rack with LED flood bar, camp gear, window panel and red fuel pack'],
  ['grille', 'Grille lights', GrilleIcon, 'Four amber LEDs clipped into the grille around the emblem'],
  ['guard', 'Bull guard', GuardIcon, 'Black tubular guard, skid plate, red shackles and twin LED lamps'],
]

function LightSwitch({ build, controls }) {
  const lamps = [
    build.grille && 'Grille lights',
    build.guard && 'Guard lights',
    build.ditch && 'Ditch lights',
    (build.roof === 'rack' || build.roof === 'tent') && 'Flood bar',
  ].filter(Boolean)
  if (!lamps.length) return null
  return (
    <button type="button" className="workshop-lights" aria-label="Off-road lights"
      title={lamps.join(', ')} aria-pressed={build.lit} onClick={controls.toggleTrailLights}>
      <Lightbulb size={16} aria-hidden="true" />
      {build.lit ? 'Lights on' : 'Lights off'}
    </button>
  )
}

function Parts({ build, controls, boxOpen, tentOpen, trailerOpen, camperOpen, testingBrakes }) {
  const rackOn = build.hitch === 'bikes'
  const trailer = build.hitch === 'trailer'
  const camper = build.hitch === 'camper'
  const towing = towable(build.hitch)
  const tools = useRef(null)
  const previousHitch = useRef(build.hitch)
  // Reveal the new controls only on a hitch change. Operating the doors
  // should leave the scroll position alone.
  useEffect(() => {
    if (towing && previousHitch.current !== build.hitch)
      tools.current.scrollIntoView({ block: 'nearest' })
    previousHitch.current = build.hitch
  }, [build.hitch, towing])
  const roofOn = build.roof === 'box'
  const tentOn = build.roof === 'tent'
  const loadedRack = build.roof === 'rack'
  const equipment = { ...build, roof: loadedRack, carrier: build.hitch === 'spare' }
  return (
    <div className="parts-grid" role="group" aria-label="Vehicle accessories">
      <button type="button" aria-label="Bike rack" aria-pressed={rackOn}
        title={rackOn ? 'Remove bikes and Yakima RidgeBack 2' : 'Fit the rack with two Trek bikes'}
        onClick={controls.toggleRack}>
        <Bike size={20} aria-hidden="true" />
        Bike rack
        <small>{rackOn ? 'Remove' : 'Install'}</small>
      </button>
      <RoofBoxButton active={roofOn} open={boxOpen}
        onClick={() => controls.toggleRoof(roofOn ? 'lid' : 'box')} />
      <button type="button" aria-label="Roof tent" aria-pressed={tentOn}
        aria-expanded={tentOn ? tentOpen : undefined}
        title={tentOn ? (tentOpen ? 'Fold roof tent' : 'Deploy roof tent') : 'Install a folding tent on a Prinsu rack with an LED flood bar'}
        onClick={() => controls.toggleRoof('tent')}>
        <Tent size={20} aria-hidden="true" />
        Roof tent
        <small>{tentOn ? (tentOpen ? 'Fold' : 'Deploy') : loadedRack ? 'Fit tent' : 'Install'}</small>
      </button>
      {packages.map(([id, label, Icon, description]) => (
        <button key={id} type="button" data-part={id} aria-label={label} aria-pressed={equipment[id]}
          title={equipment[id] ? 'Remove ' + label : description}
          onClick={() => controls.toggleTrail(id)}>
          <Icon size={20} aria-hidden="true" />
          {label}
          <small>{equipment[id] ? 'Remove' : id === 'roof' && tentOn ? 'Load gear' : 'Install'}</small>
        </button>
      ))}
      <button type="button" className="tow-option" aria-label="U-Haul trailer" aria-pressed={trailer}
        title="5×8 enclosed cargo trailer with a 2-inch ball mount and 4-flat lighting harness"
        onClick={controls.toggleTrailer}>
        <svg width="29" height="20" viewBox="0 0 38 26" aria-hidden="true">
          <path d="M1 21h35V4H12q-4 0-4 4v12" stroke="currentColor" fill="#fff" strokeWidth="1.6"/>
          <path fill="#f06523" d="M9 11h26v6H9z"/>
          <path fill="currentColor" d="M12 6h16v3H12zM9 18H2v2h7z"/>
          <circle cx="24" cy="21" r="4.5" fill="#24292f" stroke="white"/>
          <circle cx="24" cy="21" r="1.8" fill="white"/>
        </svg>
        <span>U-Haul 5×8<small>{trailer ? 'Remove' : 'Install'}</small></span>
      </button>
      <button type="button" className="tow-option" aria-label="Camper" aria-pressed={camper}
        title={camper ? 'Remove camper' : 'Install a Road Toad Abode camper with side doors and a rear galley'}
        onClick={controls.toggleCamper}>
        <CamperIcon />
        <span>Camper<small>{camper ? 'Remove' : 'Install'}</small></span>
      </button>
      <div className="part-tools" ref={tools} data-camper={camper}>
        {camper && <>
          <small className="camper-spec" role="status">Road Toad Abode · 13″ wheels · 470 lb dry · 1,000 lb gross</small>
          <button type="button" onClick={controls.toggleCamperDoor} aria-expanded={camperOpen}>
            <DoorOpen size={16} aria-hidden="true" /> {camperOpen ? 'Close doors' : 'Open doors'}
          </button>
          <button type="button" onClick={controls.toggleTrailerDoor} aria-expanded={trailerOpen}>
            <CookingPot size={16} aria-hidden="true" /> {trailerOpen ? 'Close galley' : 'Open galley'}
          </button>
        </>}
        {trailer && (
          <button type="button" onClick={controls.toggleTrailerDoor} aria-expanded={trailerOpen}>
            <Warehouse size={17} aria-hidden="true" /> {trailerOpen ? 'Close door' : 'Open door'}
          </button>
        )}
        {towing && (
          <button type="button" className="brake-check" aria-pressed={testingBrakes} onClick={controls.testBrakes}>
            <Lightbulb size={17} aria-hidden="true" /> {testingBrakes ? 'Braking' : 'Brake check'}
          </button>
        )}
        {(tentOn || roofOn) && (
          <button type="button" className="remove-roof" onClick={() => controls.toggleRoof(tentOn ? 'remove' : 'box')}>
            <X size={15} aria-hidden="true" /> Remove roof {tentOn ? 'tent' : 'box'}
          </button>
        )}
      </div>
    </div>
  )
}

const descriptions = {
  'Original Pearl': 'SE wheels and factory roof cap',
  'Street Sport': '22″ wheels, 2″ spacers and aero',
  Overland: 'Lift, bull guard, grille lights, Prinsu rack and spare',
  'Weekend Explorer': 'Tent on a Prinsu rack and two Trek bikes',
}

const actions = { rename: 'Rename', duplicate: 'Duplicate', replace: 'Replace', delete: 'Delete' }

function BuildList({ items, current, load, edit }) {
  const [menu, setMenu] = useState(null)
  if (!items.length) return (
    <div className="build-empty">
      <BuildProfile build={current} />
      <strong>No saved builds yet</strong>
      <p>Save a copy to keep it while you try other setups.</p>
    </div>
  )
  return items.map(({ name, build }) => {
    const active = sameBuild(build, current)
    return (
      <div className="build-row" key={name} data-selected={active}>
        <button type="button" className="build-choose" aria-pressed={active}
          aria-label={name} onClick={() => { setMenu(null); load(build) }}>
          <BuildProfile build={build} />
          <span>
            <strong>{name}</strong>
            <small>{edit ? describeBuild(build) : descriptions[name]}</small>
          </span>
          {active ? <Check size={18} /> : <ChevronRight size={17} />}
        </button>
        {edit && (
          <button type="button" className="icon-btn build-more" aria-label={'Manage ' + name}
            aria-expanded={menu === name} onClick={() => setMenu(menu === name ? null : name)}>
            <Ellipsis size={19} />
          </button>
        )}
        {edit && menu === name && (
          <div className="build-menu">
            {Object.entries(actions).map(([action, label]) => (
              <button key={action} className={action === 'delete' ? 'danger' : ''}
                type="button" onClick={() => edit({ action, target: name })}>{label}</button>
            ))}
          </div>
        )}
      </div>
    )
  })
}

function describeBuild(build) {
  return [
    build.sport ? 'Sport' : build.wheels ? 'Lift' : 'SE',
    build.paint !== ORIGINAL_PAINT && paintName(build.paint, build.paint.toUpperCase()),
    build.roof === 'rack' && 'Prinsu',
    build.roof === 'tent' && 'Tent on Prinsu',
    build.roof === 'box' && 'Box',
    build.hitch === 'spare' && 'Spare',
    build.hitch === 'bikes' && 'Bikes',
    build.hitch === 'trailer' && 'U-Haul',
    build.hitch === 'camper' && 'Camper',
    build.ditch && 'Ditch lights',
    build.grille && 'Grille lights',
    build.guard && 'Bull guard',
    !build.lit && 'Lights off',
    build.spoiler && 'Gloss-black spoiler',
  ].filter(Boolean).join(' · ')
}

function BuildForm({ change, manage, done, cancel }) {
  const { action, target } = change
  const [error, setError] = useState('')
  const label = actions[action] ?? 'Save'
  const confirm = action === 'delete' || action === 'replace'
  function submit(event) {
    event.preventDefault()
    const error = manage({ ...change, name: new FormData(event.currentTarget).get('name') })
    if (error) setError(error)
    else done()
  }
  return (
    <form className="build-form" onSubmit={submit} onKeyDown={(e) => {
      if (e.key === 'Escape') { e.stopPropagation(); cancel() }
    }}>
      <strong>{label} {action === 'save' ? 'current build' : '“' + target + '”'}</strong>
      {confirm ? (
        <p>{action === 'delete'
          ? 'Remove this saved copy? Your current setup will stay on the car.'
          : 'Overwrite this saved copy with the current paint and equipment?'}</p>
      ) : (
        <input name="name" type="text" required autoFocus autoComplete="off" maxLength={32}
          defaultValue={action === 'rename' ? target : action === 'duplicate' ? target.slice(0, 27) + ' copy' : ''}
          placeholder="Build name" aria-label="Build name" onChange={() => setError('')} />
      )}
      {error && <p className="danger" role="alert">{error}</p>}
      <div>
        <button type="button" className="secondary" autoFocus={confirm} onClick={cancel}>Cancel</button>
        <button type="submit" className={action === 'delete' ? 'primary remove' : 'primary'}>{label}</button>
      </div>
    </form>
  )
}

export function WorkshopPanel({ library, details, spinning, close, controls, children, installing, caption }) {
  const tray = useRef(null)
  useEffect(() => attachTraySwipe(tray.current, close), [close])
  const label = details ? 'Vehicle details' : 'Accessories'
  return (
    <>
      <div className="build-heading">
        <div aria-live="polite">
          <strong>{details ? 'Pearl' : buildName(library)}</strong>
          <small>{details ? '2022 Toyota RAV4 Hybrid SE AWD'
            : library.temporary ? 'Session only · Storage unavailable' : 'Autosave on this device'}</small>
        </div>
        <span className="orbit-keyboard" id="workshop-help">
          Drag to rotate or pinch to zoom.{' '}
          {!details && 'Tap a door, the hood or the liftgate to open or close it. '}
          Swipe the tray down on mobile or press Escape to close {label}.
        </span>
        {!details && <LightSwitch build={library.current} controls={controls} />}
        {details && controls && (
          <button type="button" className="icon-btn workshop-rotate"
            aria-label={spinning ? 'Pause rotation' : 'Resume rotation'}
            title={spinning ? 'Pause rotation' : 'Resume rotation'} onClick={controls.toggle}>
            {spinning ? <Pause size={16} aria-hidden="true" /> : <RotateCw size={17} aria-hidden="true" />}
          </button>
        )}
        <button type="button" className="icon-btn workshop-close" aria-label={'Close ' + label}
          title={'Close ' + label + ' (Esc)'} onClick={close} autoFocus={details}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      {installing && (
        <div className="workshop-progress">
          <span>{caption}</span>
          <button type="button" className="skip-fitting" aria-label="Skip installation" onClick={controls.skipFitting}>
            <SkipForward size={14} aria-hidden="true" /> Skip
          </button>
        </div>
      )}
      <aside className="build-panel" id={details ? 'vehicle-details' : 'garage-gear'}
        ref={tray} aria-label={details ? label : 'Customize Pearl'}>
        <div className="build-grip" aria-hidden="true" />
        {children}
      </aside>
    </>
  )
}

export function BuildPanel({ library, boxOpen, tentOpen, trailerOpen, camperOpen, testingBrakes, ...panel }) {
  const [tab, setTab] = useState('Parts')
  const [change, edit] = useState(null)
  const { current, saved, instant } = library
  const { controls } = panel
  return (
    <WorkshopPanel library={library} {...panel}>
      {change ? (
        <BuildForm change={change} manage={controls.manageBuild} cancel={() => edit(null)}
          done={() => { edit(null); setTab('My builds') }} />
      ) : (
        <>
          <div className="build-tabs" role="group" aria-label="Customize Pearl">
            {['Parts', 'Paint', 'Presets', 'My builds'].map((label) => (
              <button type="button" key={label} aria-pressed={tab === label}
                autoFocus={tab === label} onClick={() => {
                  if (label === 'Paint' && tab !== 'Paint') controls.previewPaint()
                  setTab(label)
                }}>
                {label === 'Paint' && <span className="tab-paint" style={{ backgroundColor: current.paint }} aria-hidden="true" />}
                {label}{label === 'My builds' && saved.length > 0 && <b>{saved.length}</b>}
              </button>
            ))}
          </div>
          <div className="build-body" key={tab}>
            {tab === 'Parts' ? (
              <Parts build={current} boxOpen={boxOpen} tentOpen={tentOpen} controls={controls}
                trailerOpen={trailerOpen} camperOpen={camperOpen} testingBrakes={testingBrakes} />
            ) : tab === 'Paint' ? (
              <PaintPanel paint={current.paint} controls={controls} />
            ) : (
              <BuildList items={tab === 'Presets' ? buildPresets : saved} current={current}
                load={controls.loadBuild} edit={tab === 'My builds' ? edit : null} />
            )}
          </div>
          <div className="build-footer">
            <button type="button" role="switch" className="instant-switch" aria-checked={instant}
              title="Skip installation and removal animations for parts, presets and saved builds"
              onClick={() => controls.setInstant(!instant)}>
              <span aria-hidden="true" /> Instant installs
            </button>
            <button type="button" className="primary" onClick={() => edit({ action: 'save' })}>
              <BookmarkPlus size={16} /> Save build
            </button>
          </div>
        </>
      )}
    </WorkshopPanel>
  )
}
