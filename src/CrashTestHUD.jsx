import React, { useCallback, useState } from 'react'
import {
  ArrowLeft,
  Camera,
  ChevronDown,
  Star,
  Users,
  Focus,
  Pause,
  Play,
  StepBack,
  StepForward,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { contactTime, minMph, maxMph } from './crashTest.js'
import { programs } from './labPrograms.js'
import { LabRange } from './LabRange.jsx'
import { buckleStep, frontLimit, intrusionStep, travelStep } from './model/labReport.js'
import './crashTest.css'

const impacts = [
  [0, 'Frontal', 'Barrier'],
  [1, 'Driver side', 'T-bone'],
  [-1, 'Passenger side', 'T-bone'],
]

const groups = [
  ['impact', 'Impact'],
  ['structure', 'Structure'],
  ['avoidance', 'Rear & ADAS'],
]

const programCaptions = {
  rollover: 'Fishhook maneuver',
  roof: 'Roof press',
  restraint: 'Rear impact',
  front: 'Vehicle or pedestrian',
  rear: 'Obstacle or crossing',
  night: 'Night track',
}

function PlanViewCar({ transform }) {
  return (
    <g transform={transform}>
      <rect x="-9" y="-20" width="18" height="40" rx="6" fill="#eef2f7" />
      <path
        d="M-7 -10Q0 -13 7 -10L5 -4H-5ZM-6 12H6L7 15H-7ZM-7 -7L-6 -3V10H-7ZM7 -7L6 -3V10H7Z"
        fill="#323c49"
      />
      <rect x="-4" y="-2" width="8" height="5" rx="1" fill="#667688" />
    </g>
  )
}

function Diagram({ side }) {
  return (
    <svg className="lab-diagram" aria-hidden="true" viewBox="0 0 92 46" fill="none">
      <PlanViewCar transform={side ? 'translate(46 23)' : 'translate(24 23) rotate(90)'} />
      {side ? (
        <g transform={side > 0 ? '' : 'translate(92) scale(-1 1)'}>
          <rect x="0" y="14" width="20" height="18" rx="4" fill="#ffc638" />
          <path d="M8 16Q12 23 8 30L4 28V18Z" fill="#252932" />
          <path d="M23 23H33M28 18L33 23L28 28" stroke="#ffc638" strokeWidth="2.5" />
        </g>
      ) : (
        <>
          <path d="M51 23H68M62 17L68 23L62 29" stroke="#ffc638" strokeWidth="2.5" />
          <path d="M81 2V44" stroke="#ffc638" strokeWidth="12" />
          <path
            d="M75 12L87 3M75 24L87 15M75 36L87 27M80 44L87 39"
            stroke="#222936"
            strokeWidth="4"
          />
        </>
      )}
    </svg>
  )
}

function ProgramDiagram({ id }) {
  const front = id === 'front'
  return (
    <svg className="lab-diagram" aria-hidden="true" viewBox="0 0 92 46" fill="none">
      {id === 'roof' || id === 'rollover' ? (
        <>
          <path d="M8 42H84" stroke="#667688" strokeWidth="2" />
          <g transform={id === 'roof' ? '' : 'rotate(-24 31 41)'}>
            <path d="M28 32V41H36V32M56 32V41H64V32" fill="#9baabd" />
            <path d="M26 36V26L30 22L34 12Q46 10 58 12L62 22L66 26V36Z" fill="#eef2f7" />
            <path d="M34 22L36 14H56L58 22ZM35 26H57L54 32H38Z" fill="#323c49" />
            <path d="M28 28H33M59 28H64" stroke="#667688" strokeWidth="3" />
          </g>
          {id === 'roof' ? (
            <path d="M9 18L45 3M56 2L63 17M54 14L63 17L66 8" stroke="#ffc638" strokeWidth="4" />
          ) : (
            <path d="M72 33Q80 11 52 4M60 1L52 4L57 12" stroke="#ffc638" strokeWidth="3" />
          )}
        </>
      ) : id === 'restraint' ? (
        <>
          <path d="M26 4L29 16M30 19L35 39H62" stroke="#eef2f7" strokeWidth="8" />
          <circle cx="42" cy="10" r="7" fill="#ffc638" />
          <path d="M42 19L45 30H65L71 43" stroke="#ffc638" strokeWidth="7" strokeLinejoin="round" />
          <path d="M5 24H21M15 18L21 24L15 30" stroke="#ffc638" strokeWidth="3" />
        </>
      ) : id === 'night' ? (
        <>
          <path d="M4 3H89M4 43H89" stroke="#667688" strokeDasharray="9 6" strokeWidth="2" />
          <PlanViewCar transform="translate(24 23) rotate(90)" />
          <path d="M45 15L87 6V22H45ZM45 24H87V40L45 31Z" fill="#ffc638" opacity=".42" />
          <path d="M46 18L82 14M46 28L82 32" stroke="#ffe090" strokeWidth="3" />
        </>
      ) : (
        <>
          <PlanViewCar transform={'translate(24 23) rotate(' + (front ? 90 : -90) + ')'} />
          <path
            d="M49 17Q53 23 49 29M55 12Q62 23 55 34M61 8Q71 23 61 38"
            stroke="#ffc638"
            strokeWidth="2.5"
          />
          {front ? (
            <>
              <circle cx="79" cy="10" r="4" fill="#eef2f7" />
              <path
                d="M79 16V26L73 38M79 26L85 38M70 25L79 17L87 24"
                stroke="#eef2f7"
                strokeWidth="4"
              />
            </>
          ) : (
            <rect x="72" y="4" width="16" height="38" rx="5" fill="#ffc638" />
          )}
        </>
      )}
    </svg>
  )
}

function SpeedSlider({ speeds, mph, setMph }) {
  // Scenario presets use a regular interval so native arrow keys match the available tests.
  const min = speeds ? speeds[0] : minMph
  const max = speeds ? speeds[speeds.length - 1] : maxMph
  return (
    <div className="lab-speed">
      {!speeds && (
        <label htmlFor="lab-mph">
          Impact speed
          <small id="lab-limits" data-warning={mph > 130}>
            {mph === 150
              ? 'Split + ejection'
              : mph >= 145
                ? 'Body separates'
                : mph > 130
                  ? 'Body may tear'
                  : min + ' to ' + max + ' mph'}
          </small>
        </label>
      )}
      <div className="lab-speed-track">
        <LabRange
          id="lab-mph"
          min={min}
          max={max}
          step={speeds ? speeds[1] - min : 1}
          value={mph}
          onChange={(event) => setMph(event.currentTarget.valueAsNumber)}
          aria-label={speeds ? 'Test speed' : 'Impact speed'}
          aria-describedby={speeds ? undefined : 'lab-limits'}
          aria-valuetext={mph + ' mph'}
        />
        {speeds && (
          <div className="lab-speed-marks" aria-hidden="true">
            {speeds.map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
        )}
      </div>
      <output htmlFor="lab-mph">
        {mph} <span>mph</span>
      </output>
    </div>
  )
}

function ImpactPicker({ controls, mph, setMph }) {
  return (
    <div className="lab-picker" role="group" aria-label="Choose a crash test">
      <SpeedSlider mph={mph} setMph={setMph} />
      {impacts.map(([side, title, description]) => (
        <button
          key={side}
          type="button"
          onClick={() => controls.current.chooseCrashTest(side, mph)}
        >
          <Diagram side={side} />
          <strong>{title}</strong>
          <span>
            {description} · {mph} mph
          </span>
        </button>
      ))}
    </div>
  )
}

function ProgramSetup({ program, test, controls, back, backRef }) {
  const { id, name, description, variants } = program
  const previous = test.lastProgram === id && variants.find((v) => v.id === test.lastVariant)
  const [variant, setVariant] = useState(previous || variants[0])
  const [mph, setMph] = useState(
    previous && previous.speeds.includes(test.mph) ? test.mph : variant.defaultMph,
  )
  return (
    <div className="lab-setup" role="group" aria-label={name + ' settings'}>
      <div className="lab-setup-header">
        <button type="button" ref={backRef} autoFocus aria-label="Back to tests" onClick={back}>
          <ArrowLeft size={18} />
        </button>
        <ProgramDiagram id={id} />
        <div>
          <strong>{name}</strong>
          <p>{description}</p>
        </div>
      </div>
      {variants.length > 1 && (
        <div className="lab-options" role="group" aria-label="Scenario">
          {variants.map((v) => (
            <button
              type="button"
              key={v.id}
              aria-pressed={variant.id === v.id}
              onClick={() => {
                if (variant.id === v.id) return
                setVariant(v)
                setMph(v.defaultMph)
              }}
            >
              {v.name}
            </button>
          ))}
        </div>
      )}
      <div className="lab-run">
        {variant.speeds.length > 1 && (
          <SpeedSlider speeds={variant.speeds} mph={mph} setMph={setMph} />
        )}
        <button
          type="button"
          className="lab-start"
          onClick={() => controls.current.chooseCrashTest(id, mph, variant.id)}
        >
          <Play size={15} fill="currentColor" aria-hidden="true" />
          Start test
          {variant.speeds.length === 1 && mph > 0 && (
            <span>
              · {mph} mph{id === 'restraint' && ' Δv'}
            </span>
          )}
        </button>
      </div>
    </div>
  )
}

function TestPicker({ controls, test, backRef }) {
  const last = programs.find((p) => p.id === test.lastProgram)
  const [group, setGroup] = useState(last?.group || 'impact')
  const [selected, select] = useState(null)
  const [returnFocus, setReturnFocus] = useState(null)
  const [mph, setMph] = useState(test.impactMph ?? test.mph)
  return (
    <div className="lab-chooser">
      {selected ? (
        <ProgramSetup
          program={selected}
          backRef={backRef}
          test={test}
          controls={controls}
          back={() => {
            setReturnFocus(selected.id)
            select(null)
          }}
        />
      ) : (
        <>
          <div className="lab-groups" role="group" aria-label="Test categories">
            {groups.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === group}
                onClick={() => {
                  setReturnFocus(null)
                  setGroup(id)
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {group === 'impact' ? (
            <ImpactPicker controls={controls} mph={mph} setMph={setMph} />
          ) : (
            <div className="lab-picker" data-group={group} role="group" aria-label="Choose a test">
              {programs
                .filter((p) => p.group === group)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    autoFocus={returnFocus === p.id}
                    onClick={() => select(p)}
                  >
                    <ProgramDiagram id={p.id} />
                    <strong>{p.name}</strong>
                    <span>{programCaptions[p.id]}</span>
                  </button>
                ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Timeline({ test, controls }) {
  const seek = (value) => controls.current.scrubLab(value)
  return (
    <div className="lab-scrub" role="group" aria-label="Frame controls">
      <button
        type="button"
        aria-label="Previous frame"
        title="Previous frame (,)"
        disabled={test.elapsed <= 0}
        onClick={() => controls.current.scrubLab(null, -1)}
      >
        <StepBack size={17} />
      </button>
      <LabRange
        aria-label={test.program ? 'Test timeline' : 'Crash timeline'}
        min={0}
        max={test.finish}
        step="any"
        value={test.elapsed}
        aria-valuetext={
          !test.program && test.phase === 'impact'
            ? Math.round(test.impactTime * 1000) + ' ms after contact'
            : test.elapsed.toFixed(2) + ' seconds'
        }
        onChange={(e) => seek(Number(e.currentTarget.value))}
      />
      <button
        type="button"
        aria-label="Next frame"
        title="Next frame (.)"
        disabled={test.elapsed >= test.finish}
        onClick={() => controls.current.scrubLab(null, 1)}
      >
        <StepForward size={17} />
      </button>
      <button
        type="button"
        onClick={() => seek(test.program ? test.eventTime : contactTime)}
        title={test.program ? 'Go to key event' : 'Go to first contact'}
      >
        {test.program ? 'Key event' : 'Contact'}
      </button>
    </div>
  )
}

function Balcony({ controls }) {
  const [hidden, hide] = useState(true)
  const monitor = useCallback((node) => controls.current?.labMonitor(node), [controls])
  return (
    <button
      type="button"
      className="lab-balcony"
      ref={hidden ? null : monitor}
      aria-label={hidden ? 'Show balcony' : 'Hide balcony'}
      aria-expanded={!hidden}
      onClick={() => hide(!hidden)}
    >
      <span>
        <Users size={13} aria-hidden="true" /> Balcony
      </span>
    </button>
  )
}

function Report({ stars, children }) {
  const [open, setOpen] = useState(true)
  const title = stars == null ? 'Simulation results' : 'Simulated safety report'
  return (
    <section className="lab-report" aria-label={title}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        aria-controls="lab-results"
      >
        <strong>{title}</strong>
        {stars != null && (
          <span className="lab-stars" role="img" aria-label={stars + ' out of 5 game stars'}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                size={15}
                aria-hidden="true"
                stroke="none"
                fill={n <= stars ? '#ffc638' : '#48505c'}
              />
            ))}
          </span>
        )}
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div id="lab-results" hidden={!open}>
        {children}
      </div>
    </section>
  )
}

function ProgramReport({ program, test }) {
  const { title, rows, note } = test.report
  const variant = program.variants.find((v) => v.id === test.variant)
  return (
    <Report>
      <div className="lab-result-type">
        <ProgramDiagram id={program.id} />
        <div>
          <strong>{title}</strong>
          <p>
            {variant.name}
            {test.mph > 0 && ' · ' + test.mph + ' mph'}
            {program.id === 'restraint' && ' Δv'}
          </p>
        </div>
      </div>
      <dl className="lab-measures">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="lab-rating-note">{note} Simulation only. No safety rating.</p>
    </Report>
  )
}

function SafetyReport({ test, kind }) {
  const { travel, bags, deformation, stars } = test.report
  return (
    <Report stars={stars}>
      <div className="lab-result-type">
        <Diagram side={test.side} />
        <div>
          <strong>
            {kind} · {test.mph} mph
          </strong>
          <p>
            {deformation} mm {test.side ? 'door intrusion' : 'nose crush'} · {bags} airbags
          </p>
        </div>
      </div>
      <h3>{test.mph === 150 ? 'Head travel before release' : 'Peak head movement'}</h3>
      <dl>
        {['Driver', 'Passenger', 'Rear left', 'Rear right'].map((label, i) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{travel[i]} mm</dd>
            <span aria-hidden="true">
              <i style={{ width: Math.min(100, travel[i] / 3.5) + '%' }} />
            </span>
          </div>
        ))}
      </dl>
      <p className="lab-rating-note">
        {test.mph > 130 && (
          <strong>
            {test.mph === 150
              ? 'Scripted split and rear ' +
                (test.side > 0 ? 'right' : 'left') +
                ' dummy ejection. '
              : test.mph >= 145
                ? 'Scripted body separation. '
                : 'Simulated structural failure. '}
          </strong>
        )}
        The game deducts one star per {travelStep} mm of average head movement and per{' '}
        {test.side
          ? `${intrusionStep} mm of door intrusion`
          : `${buckleStep} mm of nose crush beyond ${frontLimit} mm`}
        . This score cannot predict real safety.
      </p>
    </Report>
  )
}

function glassSetup(side) {
  if (!side) return 'Front windows down · Rear up'
  return side > 0 ? 'Left glass up · Right removed' : 'Right glass up · Left removed'
}

function phaseLabel(test) {
  if (test.phase === 'result') return 'Test complete'
  if (test.paused) return 'Paused'
  if (test.count) return 'Stand by'
  if (test.program) return test.motion.status
  return test.phase === 'impact' ? 'Impact' : 'Launch'
}

export function CrashTestHUD({ test, controls, sound, soundLabel, setupBack }) {
  const { phase, driverView, count, speed, impactTime, rate, motion } = test
  const program = programs.find((p) => p.id === test.program)
  const ready = phase === 'ready'
  const kind =
    program?.name || (test.side ? (test.side > 0 ? 'Driver side' : 'Passenger side') : 'Frontal')
  const done = phase === 'result'
  const camera = driverView ? 'Trackside' : 'Dummy cam'
  return (
    <>
      {!driverView && !done && program?.id !== 'night' && <Balcony controls={controls} />}
      {done &&
        test.report &&
        (program ? (
          <ProgramReport test={test} program={program} />
        ) : (
          <SafetyReport test={test} kind={kind} />
        ))}
      {driverView && (
        <div className="lab-rows" aria-hidden="true">
          <span>Front row</span>
          <span>Rear row</span>
        </div>
      )}
      <div className="lab-bar">
        {ready ? (
          <button
            type="button"
            className="lab-exit"
            aria-label="Back to Free Drive"
            title="Back to Free Drive"
            onClick={() => controls.current.leaveCrashTest()}
          >
            <ArrowLeft size={17} aria-hidden="true" />
            Free Drive
          </button>
        ) : (
          <div className="lab-title">
            <i className="lab-target" aria-hidden="true" /> {kind}
          </div>
        )}
        <div className="lab-controls">
          <button
            type="button"
            aria-label={soundLabel}
            title={soundLabel}
            onClick={() => controls.current.toggleFreeSound()}
          >
            {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
          {ready ? (
            <div className="lab-title">
              <i className="lab-target" aria-hidden="true" /> Impact lab
            </div>
          ) : (
            <button
              type="button"
              className="lab-back"
              title="Back to tests (Esc)"
              onClick={() => controls.current.labMenu()}
            >
              <ArrowLeft size={17} aria-hidden="true" />
              Back to tests
            </button>
          )}
        </div>
      </div>
      {test.inspect || test.rearLook ? (
        <button
          className="lab-inspect-hint lab-auto"
          type="button"
          onClick={() => controls.current.resetLabCamera()}
          title="Reset camera (Home)"
        >
          <Focus size={15} aria-hidden="true" />
          {driverView ? 'Reset view' : 'Auto camera'}
        </button>
      ) : (
        !driverView &&
        !done &&
        (ready || phase === 'countdown' || test.paused) && (
          <div className="lab-inspect-hint" aria-hidden="true">
            {phase === 'countdown' && !program && !test.paused ? (
              glassSetup(test.side)
            ) : (
              <>
                Drag to rotate <span>· Scroll to zoom</span>
                <span>· Pinch to zoom</span>
              </>
            )}
          </div>
        )
      )}
      {test.paused && <Timeline test={test} controls={controls} />}
      {ready ? (
        <TestPicker controls={controls} test={test} backRef={setupBack} />
      ) : (
        <div className="lab-readout">
          <div className={program ? 'lab-data lab-telemetry' : 'lab-data'}>
            <div className="lab-label" role="status">
              {phaseLabel(test)}
            </div>
            <div className="lab-display">
              {count ? (
                <>
                  <b>{count}</b>{' '}
                  <span>
                    {kind}
                    {test.mph > 0 && ' · ' + test.mph + ' mph'}
                    {program?.id === 'restraint' && ' Δv'}
                  </span>
                </>
              ) : program ? (
                <strong>{motion.reading}</strong>
              ) : (
                <>
                  <b>{done ? test.mph : Math.round(Math.abs(speed) / 0.44704)}</b>
                  <span>{done ? 'mph at impact' : 'mph'}</span>
                  {phase === 'impact' && <small>+{Math.round(impactTime * 1000)} ms</small>}
                </>
              )}
            </div>
          </div>
          <div className="lab-sight">
            {!done && !test.paused && rate > 0 && rate < 1 && (
              <span className="lab-rate">1/{Math.round(1 / rate)} speed</span>
            )}
            <div className="lab-controls">
              <button
                type="button"
                onClick={() => controls.current.toggleTestCamera()}
                title={camera + ' (V)'}
              >
                <Camera size={16} aria-hidden="true" />
                {camera}
              </button>
              {!done && (
                <button
                  type="button"
                  className="lab-pause"
                  aria-label={test.paused ? 'Resume test' : 'Pause test'}
                  title={test.paused ? 'Resume (Space)' : 'Pause (Space)'}
                  onClick={() => controls.current.pauseLab()}
                >
                  {test.paused ? (
                    <Play size={18} fill="currentColor" />
                  ) : (
                    <Pause size={18} fill="currentColor" />
                  )}
                </button>
              )}
              {done && (
                <button
                  type="button"
                  className="lab-replay"
                  onClick={() => controls.current.replayCrashTest()}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                  Replay
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
