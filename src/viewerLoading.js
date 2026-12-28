// Percentages weight completed setup stages. Nothing advances on a clock.
// A direct inspection link builds the same vehicle first, then its internals.
const garage = {
  viewer: [6, 'Scene files'],
  studio: [18, 'Studio lighting'],
  shell: [28, 'Body panels'],
  cabin: [42, 'Cabin and glass'],
  trim: [56, 'Dashboard and seats'],
  surfaces: [66, 'Paint and trim'],
  geometry: [78, 'Model geometry'],
  wheels: [86, 'Wheels and mirrors'],
  render: [94, 'Rendering the garage'],
}
const inspection = {
  parts: [6, 'Component files'],
  bay: [16, 'Engine bay'],
  engine: [29, 'Engine internals'],
  hybrid: [39, 'Hybrid system'],
  chassis: [50, 'Chassis and suspension'],
  wiring: [60, 'Wiring and sensors'],
  doors: [68, 'Doors and bumpers'],
  grouping: [76, 'Mechanical assemblies'],
  panels: [84, 'Body panels'],
  equipment: [90, 'Wheels and accessories'],
  draw: [96, 'Rendering the exploded view'],
}

export function loadingProgress(stage, inspecting, direct) {
  const steps = inspecting ? inspection : garage
  const [weight, detail] = steps[stage]
  const percent = direct ? Math.round(inspecting ? 55 + weight * 0.45 : weight * 0.55) : weight
  const keys = Object.keys(steps)
  const i = keys.indexOf(stage)
  const recent = keys.slice(Math.max(0, i - 2), i).map((key) => steps[key][1])
  return { detail, percent, recent }
}

// Prepared groups can be cheap enough to attach several in one frame.
// Always give the browser a chance to paint after a costly group.
export function advanceBuild(steps, budget = 0) {
  if (!budget) return steps.next()
  const end = performance.now() + budget
  let step
  do {
    step = steps.next()
  } while (!step.done && performance.now() < end)
  return step
}

// Let the browser paint each milestone before tackling the next group of parts.
// Closing the view also runs the generator's finally block for a partial build.
export function runStartup(steps, report, complete, fail, budget = 0) {
  let frame
  function advance() {
    try {
      const { value, done } = advanceBuild(steps, budget)
      if (done) {
        complete(value)
        return
      }
      report(value)
      frame = requestAnimationFrame(advance)
    } catch (error) {
      fail(error)
    }
  }
  frame = requestAnimationFrame(advance)
  return () => {
    cancelAnimationFrame(frame)
    steps.return()
  }
}

// Non-interactive callers can consume the exact same geometry in one pass.
export function finishBuild(steps) {
  let step = steps.next()
  while (!step.done) step = steps.next()
  return step.value
}
