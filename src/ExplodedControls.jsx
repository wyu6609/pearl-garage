import React, { useEffect } from 'react'
import { Layers3, Minus, Plus, RotateCcw, X, Scan } from 'lucide-react'
import { useLanguage } from './language.jsx'
import './exploded.css'

const tabs = {
  all: [
    'Whole car',
    ['lampLeft', 'Headlight'],
    ['rearLampLeft', 'Tail light'],
    ['frontLeft', 'Doors'],
    ['roofSkin', 'Roof'],
    ['frontWheel', 'Wheels & brakes'],
  ],
  trailer: [
    'U-Haul',
    ['towLink', 'Hitch'],
    ['towFrame', 'Running gear'],
    ['towBox', 'Box'],
    ['towDoor', 'Rear door'],
    ['towCargo', 'Cargo'],
  ],
  chassis: [
    'Chassis',
    ['frame', 'Frame'],
    ['leftTrim', 'Body trim'],
    ['frontBumper', 'Bumpers'],
    ['hitch', 'Hitch'],
    ['wiring', 'Wiring'],
  ],
  engine: [
    'Engine', ['engineCore', 'Inline four'], ['transaxle', 'eCVT'],
    ['fuel', 'Fuel injection'], ['manifold', 'Manifolds'], ['cooling', 'Cooling'],
  ],
  hybrid: [
    'Hybrid',
    ['transaxle', 'eCVT'],
    ['battery', 'Battery'],
    ['rear', 'Rear drive'],
    ['inverter', 'Inverter'],
  ],
  underside: [
    'Underside',
    ['suspension', 'Suspension'],
    ['exhaust', 'Exhaust'],
    ['floor', 'Tank & shields'],
    ['underCover', 'Under cover'],
  ],
  sport: [
    'Sport',
    ['sportFront', 'Splitter'],
    ['sportSides', 'Side skirts'],
    ['sportRear', 'Diffuser'],
    ['frontWheel', 'Sport wheel'],
  ],
  trail: [
    'Off-road',
    ['trailDitch', 'Ditch lights', 'ditch'],
    ['trailGrille', 'Grille lights', 'grille'],
    ['trailGuard', 'Bull guard', 'guard'],
    ['trailRoof', 'Prinsu rack', 'platform'],
    ['trailTent', 'Roof tent', 'tent'],
    ['trailGear', 'Gear', 'roof'],
    ['trailPanel', 'Side panel', 'roof'],
    ['trailCarrier', 'Carrier', 'carrier'],
    ['frontWheel', 'KO2 wheel', 'wheels'],
  ],
  bikes: ['Bikes', ['rack', 'Rack'], ['inner', 'Inner Trek'], ['outer', 'Outer Trek']],
}

const camperTabs = {
  ...tabs,
  trailer: [
    'Camper',
    ['towLink', 'Hitch'],
    ['towFrame', 'Running gear'],
    ['towBox', 'Shell'],
    ['towDoor', 'Doors'],
    ['towCargo', 'Cabin'],
    ['towGalley', 'Galley'],
  ],
}
const transmission = [
  ['transaxle', 'eCVT'],
  ['MG1', 'MG1'],
  ['MG2', 'MG2'],
  ['powerSplit', 'Power split'],
]
const bumpers = [
  ['frontBumper', 'Front bumper'],
  ['rearBumper', 'Rear bumper'],
]
const doors = [
  ['frontLeft', 'Front L'],
  ['frontRight', 'Front R'],
  ['rearLeft', 'Rear L'],
  ['rearRight', 'Rear R'],
  ['liftgate', 'Liftgate'],
]
const trim = [
  ['leftTrim', 'Left trim'],
  ['rightTrim', 'Right trim'],
]
const wheels = [
  ['frontWheel', 'Front wheel'],
  ['frontBrake', 'Front brake'],
  ['rearWheel', 'Rear wheel'],
  ['rearBrake', 'Rear brake'],
]

const wiring = [
  ['wiring', 'Wiring'],
  ['engineWiring', 'Engine bay'],
  ['cabinWiring', 'Body'],
  ['forwardCamera', 'Sensors'],
]
const sensors = [
  ['forwardCamera', 'Front cam'],
  ['backupCamera', 'Rear cam'],
  ['frontRadar', 'Radar'],
  ['leftRadar', 'Blind spot'],
]
const routes = {
  wiring: [['#82c6f4', 'Engine'], ['#e8ad30', 'Lights'], ['#1a897b', 'Body'], ['#d83836', '12 V']],
  cabinWiring: [['#287baa', 'Dash'], ['#586d83', 'Roof'], ['#1a897b', 'Doors'], ['#d83836', '12 V']],
  engineWiring: [['#82c6f4', '82111 · Engine'], ['#e8ad30', '82114 · Front'], ['#d83836', '12 V']],
}
const hints = {
  trailer: 'U-Haul 5×8 · Tap a part to trace its mount',
  towLink: '2-inch ball · Safety chains · Four-flat harness',
  towFrame: 'A-frame · Axle, leaf springs and wheels',
  towBox: 'Cargo box · Roof, sidewalls, tie rails and floor',
  towDoor: 'Roll-up door · Lamps, seals and plate',
  towCargo: 'Moving load · Select an item to trace its packed position',
  sport: 'Sport kit · Select a part to trace its mount',
  sportFront: 'Front splitter · Winglets and supports',
  sportSides: 'Side skirts · Gloss black finish',
  sportRear: 'Rear skirts · Twin-channel diffuser',
  trail: 'Off-road kit · Select a part to trace its mount',
  trailDitch: 'Ditch lights · Hood brackets, hinge bolts and LED pods',
  trailGrille: 'Grille lights · Four amber LEDs and harness',
  trailGuard: 'Bull guard · Mounts, skid plate, shackles and LED pods',
  trailRoof: 'Prinsu rack · Mounts and flood bar',
  trailTent: 'Roof tent · Prinsu platform and mounting feet',
  trailGear: 'Camp gear · Starlink Mini · Recovery boards',
  trailPanel: 'Slotted side panel · Fuel can and lock',
  trailCarrier: 'Swing-away carrier · KO2 spare and camera',
  roofSkin: 'Roof panel · Moonroof · Flush rails',
  rearLampLeft: 'Left · Quarter panel and liftgate',
  chassis: 'Body rails · Side trim · Bumpers · Hitch',
  frame: '40% opens the deck · 100% lifts the spare',
  leftTrim: 'Left · Wheel arches and rocker trim',
  rightTrim: 'Right · Wheel arches and rocker trim',
  frontBumper: 'Front · Grille, absorber and impact beam',
  rearBumper: 'Rear · Cover, reinforcement and reflectors',
  hitch: 'CURT Class 3 · 2″ receiver · One welded unit',
  forwardCamera: 'Windshield · Forward recognition camera',
  backupCamera: 'Liftgate · Rear camera and optics',
  frontRadar: 'Grille · Millimeter-wave radar',
  leftRadar: 'Rear bumper · Left blind spot radar',
  underCover: 'Engine shields · Oil service access door',
  frontLeft: 'Front left · Driver door',
  frontRight: 'Front right · Passenger door',
  rearLeft: 'Rear left · Door and quarter window',
  rearRight: 'Rear right · Door and quarter window',
  liftgate: 'Liftgate · Glass, frame and hardware',
  transaxle: 'P710 eCVT · Four parallel shafts',
  MG1: 'MG1 · Starter and generator',
  MG2: 'MG2 · Front traction motor',
  powerSplit: 'Power split · Sun, planets, carrier and ring',
  inner: 'Trek Madone · Inner cradle',
  outer: 'Trek Madone · Outer cradle',
  frontBrake: 'Front · Vented disc and floating caliper',
  rearBrake: 'Rear · Disc and parking brake actuator',
}

const camperHints = {
  all: 'Pearl + Road Toad Abode · Choose Camper to inspect it',
  hitch: 'CURT receiver · Ball mount and camper coupler',
  trailer: 'Road Toad Abode · Tap a part to trace its mount',
  towFrame: 'Camper chassis · Axle, leaf springs and 13″ wheels',
  towBox: 'Teardrop shell · Roof, walls and floor',
  towDoor: 'Side doors, windows and rear hatch',
  towCargo: 'Sleeping cabin · Queen bed, lamps and shelves',
  towGalley: 'Rear galley · Counter, stove and cooler',
}
const sportHints = {
  frontWheel: 'Front · SportContact 7 · 22″ alloy · 2″ spacer',
  rearWheel: 'Rear · SportContact 7 · 22″ alloy · 2″ spacer',
  lampLeft: 'Smoked lens · Bi-LED projector',
}
function equipmentHint(mode, { sport, spoiler, wheels, roof, tent, carrier, trailer, camper }) {
  if (camper && camperHints[mode]) return camperHints[mode]
  if (trailer && mode === 'all') return 'Pearl + U-Haul 5×8 · Choose U-Haul to inspect the trailer'
  if (trailer && mode === 'hitch') return 'CURT receiver · Ball mount and U-Haul coupler'
  if (sport && sportHints[mode]) return sportHints[mode]
  if (spoiler && mode === 'liftgate') return 'Liftgate · Roof spoiler, cap and stop lamp'
  if (wheels && mode === 'frontWheel') return 'Front KO2 · 1-inch spacer and bronze wheel'
  if (wheels && mode === 'rearWheel') return 'Rear KO2 · 1-inch spacer and bronze wheel'
  if (tent && mode === 'roofSkin') return 'Roof · Prinsu platform and wedge tent'
  if (roof && mode === 'roofSkin') return 'Roof · Prinsu rack and side panel'
  if (carrier && mode === 'hitch') return 'CURT receiver · Swing arm and KO2 spare'
  return hints[mode]
}

export function ExplodedControls({ state, controls, stage, trigger, onDone }) {
  const { t } = useLanguage()
  useEffect(() => {
    const canvas = stage.current.querySelector('canvas')
    const button = trigger.current
    canvas.focus({ preventScroll: true })
    function key(event) {
      if (event.key === 'Escape' && !event.repeat) onDone()
      if (event.key !== 'Tab') return
      const items = stage.current.querySelectorAll(
        'canvas, .exploded-tools button:not([disabled]), .exploded-tools input',
      )
      const first = items[0],
        last = items[items.length - 1]
      if (
        (event.shiftKey && document.activeElement === first) ||
        (!event.shiftKey && document.activeElement === last)
      ) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus({ preventScroll: true })
      }
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      button?.focus({ preventScroll: true })
    }
  }, [])
  const { mode, amount, target, part } = state
  const level = Math.round(amount * 100)
  const hint = equipmentHint(mode, state.equipment)
  const group = state.group
  const systems = state.equipment.camper ? camperTabs : tabs
  const detail = [sensors, wiring, transmission, doors, bumpers, trim, wheels].find((items) =>
    items.some(([id]) => id === mode),
  )
  const options = detail
    ? [[detail === sensors ? 'wiring' : group, 'Back'], ...detail]
    : [[group, 'Overview'], ...systems[group].slice(1).filter(([, , mount]) => !mount || state.equipment[mount])]
  const change = (id, tab = group) => controls.current.inspectSystem(id, tab)
  return (
    <div className="exploded-tools">
      <div className="assembly-head">
        <h2>
          <Layers3 size={21} aria-hidden="true" /> {t('Exploded view')}
        </h2>
        <div role="group" className="assembly-tabs" aria-label={t('Vehicle systems')}>
          {Object.entries(systems)
            .filter(([id]) => id === 'trailer' ? state.equipment.trailer : !['bikes', 'trail', 'sport'].includes(id) || state[id])
            .map(([id, [label]]) => (
              <button
                type="button"
                key={id}
                aria-pressed={group === id}
                onClick={() => change(id, id)}
              >
                {t(label)}
              </button>
            ))}
        </div>
        <button className="assembly-done" type="button" onClick={onDone}>
          <X size={17} /> {t('Done')}
        </button>
      </div>
      <div
        role="group"
        className="assembly-detail"
        data-count={options.length}
        aria-label={t('Inspect components')}
      >
        {options.map(([id, label]) => (
          <button type="button" key={id} aria-pressed={mode === id} onClick={() => change(id)}>
            {t(label)}
          </button>
        ))}
      </div>
      <svg className="assembly-guide" aria-hidden="true">
        <line />
        <circle r="4" />
        <circle r="5" />
      </svg>
      <div className="assembly-foot">
        <div id="part-help" role="status" aria-live="polite" className={part ? 'part-label' : ''}>
          {part ? (
            <>
              <i />
              {t(part)}
            </>
          ) : (
            routes[mode] ? (
              <span className="assembly-routes">
                {routes[mode].map(([color, label]) => (
                  <span key={label}>
                    <i style={{ backgroundColor: color }} />
                    {t(label)}
                  </span>
                ))}
              </span>
            ) : t(hint ?? 'Drag to rotate · Tap a part to trace it')
          )}
        </div>
        <div className="assembly-strip">
          <button
            type="button"
            className="assembly-action"
            onClick={() => controls.current.separate(target ? 0 : 1, true)}
          >
            {target ? <RotateCcw size={16} /> : <Layers3 size={16} />}
            {t(target ? 'Assemble' : 'Explode')}
          </button>
          <label>
            <input
              aria-label={t('Part separation')}
              type="range"
              min="0"
              max="100"
              step="1"
              value={level}
              onChange={(e) => controls.current.separate(Number(e.target.value) / 100, false)}
            />
            <span>{level}%</span>
          </label>
          <div className="assembly-zoom">
            <button type="button" aria-label={t('Zoom out')} onClick={() => controls.current.zoomOut()}>
              <Minus size={17} />
            </button>
            <button
              type="button"
              aria-label={t('Fit to view')}
              title={t('Fit to view')}
              onClick={() => change(mode)}
            >
              <Scan size={17} />
            </button>
            <button type="button" aria-label={t('Zoom in')} onClick={() => controls.current.zoomIn()}>
              <Plus size={17} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
