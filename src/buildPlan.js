import { frontLights, hasPlatform, towable } from './builds.js'

function wheelPackage(build) {
  return build.sport ? 'sport' : build.wheels ? 'wheels' : null
}

// Each ID uses the same control as a manual change. Let each action settle
// before running the next so a retained tent never receives an open command.
export function planBuild(current, target) {
  const actions = []
  const changeRoof = current.roof !== target.roof
  const changeHitch = current.hitch !== target.hitch || current.stowedBikes !== target.stowedBikes
  // Removing the spare restores its bikes. Installing it stows any fitted bikes.
  const hadBikes = current.hitch === 'bikes' || current.stowedBikes
  const needBikes = target.hitch === 'bikes' || target.stowedBikes
  if (changeHitch && towable(current.hitch)) actions.push(current.hitch)
  if (changeHitch && current.hitch === 'spare') actions.push('carrier')
  if (hadBikes && !needBikes) actions.push('bike')
  if (changeRoof && current.roof !== 'none') {
    actions.push({ rack: 'roof', tent: 'remove', box: 'box' }[current.roof])
  }
  for (const id of [...frontLights].reverse()) {
    if (current[id] && !target[id]) actions.push(id)
  }
  if (current.spoiler && !target.spoiler) actions.push('spoiler')

  // Sport and KO2 share a single wheel swap when switching directly.
  const before = wheelPackage(current)
  const after = wheelPackage(target)
  if (before !== after) actions.push(after ?? before)

  if (!current.spoiler && target.spoiler) actions.push('spoiler')
  for (const id of frontLights) {
    if (!current[id] && target[id]) actions.push(id)
  }
  if (changeRoof && target.roof !== 'none') actions.push(target.roof === 'rack' ? 'roof' : target.roof)
  if (!hadBikes && needBikes) actions.push('bike')
  if (changeHitch && target.hitch === 'spare') actions.push('carrier')
  if (changeHitch && towable(target.hitch)) actions.push(target.hitch)

  // The first lamp fitted to a bare car always powers on.
  const keepPower = frontLights.some(id => current[id] && target[id]) ||
    (!changeRoof && hasPlatform(current.roof))
  if ((keepPower ? current.lit : true) !== target.lit) actions.push('lights')
  return actions
}
