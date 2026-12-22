import React, { useEffect, useRef, useState } from 'react'
import {
  Bike, BookmarkPlus, Check, ChevronRight, Disc3, Ellipsis, Gauge, Grid3X3, Lightbulb,
  MountainSnow, Pause, RotateCw, SkipForward, SunMedium, Tent, Wind, X, Warehouse,
} from 'lucide-react'
import { buildName, buildPresets, sameBuild } from './builds.js'
import { BuildProfile } from './BuildProfile.jsx'
import { attachTraySwipe } from './buildTray.js'
import { PaintPanel } from './PaintPanel.jsx'
import { ORIGINAL_PAINT, paintName } from './paint.js'
import { RoofBoxButton } from './RoofBoxButton.jsx'
import './buildPanel.css'
import './paintPanel.css'

const packages = [
  ['sport', 'Sport', Gauge, 'Air suspension, 22-inch gloss black wheels, 2-inch spacers, Continental tires, blue calipers, aero and smoked headlights'],
  ['spoiler', 'Spoiler', Wind, 'Fit the gloss-black roof spoiler above the liftgate'],
  ['ditch', 'Ditch lights', SunMedium, 'Two adjustable LED pods on hood brackets'],
  ['wheels', 'Wheels + lift', MountainSnow, 'BFGoodrich KO2 tires, 2-inch lift and four 1-inch spacers'],
  ['carrier', 'Hitch spare', Disc3, 'Swing-away 2-inch hitch mount with KO2 spare and hub camera'],
  ['roof', 'Prinsu rack', Grid3X3, 'Rack, LED flood bar, camp gear, window panel and red fuel pack'],
]

function Parts({ build, controls, boxOpen, tentOpen, trailerOpen, testingBrakes }) {
  const rackOn = build.hitch === 'bikes'
  const towing = build.hitch === 'trailer'
  const roofOn = build.roof === 'box'
  const tentOn = build.roof === 'tent'
  const flood = build.roof === 'rack'
  const equipment = { ...build, roof: flood, carrier: build.hitch === 'spare' }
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
        title={tentOn ? (tentOpen ? 'Fold roof tent' : 'Deploy roof tent') : 'Install folded roof tent'}
        onClick={() => controls.toggleRoof('tent')}>
        <Tent size={20} aria-hidden="true" />
        Roof tent
        <small>{tentOn ? (tentOpen ? 'Fold' : 'Deploy') : 'Install'}</small>
      </button>
      {packages.map(([id, label, Icon, description]) => (
        <button key={id} type="button" aria-label={label} aria-pressed={equipment[id]}
          title={equipment[id] ? 'Remove ' + label : description}
          onClick={() => controls.toggleTrail(id)}>
          <Icon size={20} aria-hidden="true" />
          {label}
          <small>{equipment[id] ? 'Remove' : 'Install'}</small>
        </button>
      ))}
      <div className="trailer-tools">
        <button type="button" aria-label="U-Haul trailer" aria-pressed={towing}
          title="5×8 enclosed cargo trailer with a 2-inch ball mount and 4-flat lighting harness"
          onClick={controls.toggleTrailer}>
          <svg width="34" height="23" viewBox="0 0 38 26" aria-hidden="true">
            <path d="M1 21h35V4H12q-4 0-4 4v12" stroke="currentColor" fill="#fff" strokeWidth="1.6"/>
            <path fill="#f06523" d="M9 11h26v6H9z"/>
            <path fill="currentColor" d="M12 6h16v3H12zM9 18H2v2h7z"/>
            <circle cx="24" cy="21" r="4.5" fill="#24292f" stroke="white"/>
            <circle cx="24" cy="21" r="1.8" fill="white"/>
          </svg>
          <span>{towing ? 'U-Haul' : 'U-Haul 5×8 trailer'}</span>
          <small>{towing ? 'Remove' : 'Install'}</small>
        </button>
        {towing && <>
          <button type="button" onClick={controls.toggleTrailerDoor} aria-expanded={trailerOpen}>
            <Warehouse size={17} aria-hidden="true" /> {trailerOpen ? 'Close door' : 'Open door'}
          </button>
          <button type="button" aria-pressed={testingBrakes} onClick={controls.testBrakes}>
            <Lightbulb size={17} aria-hidden="true" /> {testingBrakes ? 'Braking' : 'Brake check'}
          </button>
        </>}
      </div>
      {(build.ditch || flood) && (
        <button type="button" className="part-extra" aria-label="Off-road lights"
          aria-pressed={build.lit} onClick={controls.toggleTrailLights}>
          <Lightbulb size={16} aria-hidden="true" />
          {build.ditch && flood ? 'Flood bar & ditch lights' : flood ? 'Flood bar' : 'Ditch lights'}
          <b>{build.lit ? 'On' : 'Off'}</b>
        </button>
      )}
      {(tentOn || roofOn) && (
        <button type="button" className="part-extra"
          onClick={() => controls.toggleRoof(tentOn ? 'remove' : 'box')}>
          <X size={15} aria-hidden="true" /> Remove roof {tentOn ? 'tent' : 'box'}
        </button>
      )}
    </div>
  )
}

const descriptions = {
  'Original Pearl': 'SE wheels and a gloss-black spoiler',
  'Street Sport': '22″ wheels, 2″ spacers and aero',
  Overland: 'Lift, Prinsu rack, lights and spare',
  'Weekend Explorer': 'Roof tent and two Trek bikes',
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
    build.roof === 'tent' && 'Tent',
    build.roof === 'box' && 'Box',
    build.hitch === 'spare' && 'Spare',
    build.hitch === 'bikes' && 'Bikes',
    build.hitch === 'trailer' && 'U-Haul',
    build.ditch && 'Ditch lights',
    !build.spoiler && 'No spoiler',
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
          {!details && 'Tap a side door to open or close it while browsing accessories. '}
          Swipe the tray down on mobile or press Escape to close {label}.
        </span>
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

export function BuildPanel({ library, boxOpen, tentOpen, trailerOpen, testingBrakes, ...panel }) {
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
                trailerOpen={trailerOpen} testingBrakes={testingBrakes} />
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
