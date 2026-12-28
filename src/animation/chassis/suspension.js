import * as T from 'three'
import { addUnderpinnings } from '../../model/underpinnings.js'
import { group, V, up, steel, bright, cast, rubber, blue } from './parts.js'

// Local Y follows the shock axis. Its upper mount is fixed to the body and
// the lower tube telescopes over the rod as the knuckle rises.
function spring(parts, parent, top, bottom, front, shockOnly = false) {
  const mount = group(parent, 'Suspension mount', top)
  const axis = V(top).sub(V(bottom))
  const length = axis.length()
  const direction = new T.Vector3()
  const cap = parts(mount, 'Top mount')
  const slider = parts(mount, 'Lower seat')
  const coil = !shockOnly && parts(mount, 'Coil')
  const disc = (part, color, a, b, radius, sides = 32) =>
    part.rod(color, [0, -a, 0], [0, -b, 0], radius, sides)
  const span = front ? 166 : 265
  if (!shockOnly) {
    disc(cap, cast, -17, -9, 74)
    disc(cap, rubber, -9, 0, 68)
    disc(slider, rubber, span, span + 8, 72)
    disc(slider, blue, span + 8, span + 19, 78)
    const turns = front ? 4.5 : 5.5
    const wire = Array.from({ length: 145 }, (_, i) => {
      const t = i / 144,
        angle = turns * 2 * Math.PI * t
      const r = (front ? 65 : 61) - 9 * (2 * t - 1) ** 8
      return [
        r * Math.cos(angle),
        -8 - (span - 16) * (t - 0.07 * Math.sin(2 * Math.PI * t)),
        r * Math.sin(angle),
      ]
    })
    coil.tube(blue, wire, 8.5, 144)
    coil.finish(0.27, 0.27)
  }
  if (front || shockOnly) {
    disc(cap, bright, 0, front ? 193 : 255, 11)
    disc(cap, rubber, -35, 0, 37)
    disc(cap, steel, -45, -35, 63)
    disc(cap, bright, -56, -45, 16, 6)
    for (let i = 0; i < 3; i++) {
      const x = Math.cos((2 * i * Math.PI) / 3) * 49,
        z = Math.sin((2 * i * Math.PI) / 3) * 49
      cap.rod(bright, [x, 33, z], [x, 58, z], 5)
      cap.rod(steel, [x, 45, z], [x, 52, z], 10, 6)
    }
    disc(slider, blue, length - 230, length, 26)
    disc(slider, steel, length - 241, length - 230, 27)
    disc(slider, rubber, length - 245, length - 241, 19)
    if (front) {
      for (const x of [-26, 26]) slider.rod(cast, [x, -length + 74, 0], [x, -length - 35, 0], 14)
      for (const d of [-18, 25]) slider.rod(steel, [-48, -length + d, 0], [48, -length + d, 0], 10, 6)
    } else {
      slider.rod(blue, [0, -length, -25], [0, -length, 25], 25)
      slider.rod(steel, [0, -length, -37], [0, -length, 37], 11, 6)
    }
  }
  cap.finish()
  slider.finish()
  return (rise) => {
    // Keep the lower clevis on the hub's vertical path as the strut tilts.
    direction.copy(axis)
    direction.y -= rise
    const travel = length - direction.length()
    mount.quaternion.setFromUnitVectors(up, direction.normalize())
    slider.node.position.y = travel
    if (!shockOnly) coil.node.scale.y = 1 - travel / span
  }
}

function corner(parts, parent, front, s) {
  const x = front ? -1345 : 1345
  const carrier = parts(parent, 'Wheel carrier', [x, 364, s * 685])
  const shaft = parts(parent, 'CV axle', [x, 364, s * 343])
  const arm = parts(parent, 'Lower control arm', [x, 276, s * (front ? 340 : 267)])
  const studs = parts(parent, 'Hub and studs', [x, 364, s * 805])
  const upper = !front && parts(parent, 'Upper control arm', [1403, 490, s * 332])
  const trailing = !front && parts(parent, 'Trailing arm', [920, 320, s * 614])
  const coil = front
    ? spring(parts, parent, [-1303, 803, 557 * s], [-1345, 424, 639 * s], true)
    : spring(parts, parent, [1490, 582, 493 * s], [1490, 317, 493 * s], false)
  const damper = !front && spring(parts, parent, [1525, 764, 596 * s], [1487, 339, 621 * s], false, true)
  if (!front) {
    arm.box(cast, [1490, 282, s * 493], [153, 22, 152], 10)
    carrier.rod(steel, [1382, 352, 673 * s], [1487, 339, 621 * s], 23)
    carrier.rod(cast, [1382, 301, 669 * s], [1487, 339, 621 * s], 16)
    carrier.rod(cast, [1360, 431, 670 * s], [1345, 370, 680 * s], 24)
  }
  return {
    carrier,
    arm,
    upper,
    trailing,
    shaft,
    studs,
    finish() {
      for (const part of [carrier, shaft, arm, studs]) part.finish()
      if (!front) {
        upper.finish()
        trailing.finish()
      }
    },
    update(rise, roll) {
      carrier.node.position.y = 364 + rise
      studs.node.position.y = 364 + rise
      studs.node.rotation.z = roll
      shaft.node.rotation.x = -s * Math.asin(rise / 280)
      arm.node.rotation.x = -s * Math.asin(rise / (front ? 323 : 403))
      coil(front ? rise : (rise * 226) / 403)
      if (!front) {
        upper.node.rotation.x = -s * Math.asin(rise / 338)
        trailing.node.rotation.z = Math.asin(rise / 425)
        damper(rise)
      }
    },
  }
}

export function suspension(front, rear, parts) {
  const frames = [parts(front, 'Front cradle'), parts(rear, 'Rear cradle')]
  const ends = [front, rear].map((parent, i) => [-1, 1].map((s) => corner(parts, parent, !i, s)))
  // Pull the actual cradle, bearings, shafts, and arm stampings from Garage.
  // Omit its static springs and rack in favour of the articulated versions.
  function register(section, name, geometry, color) {
    if (section !== 'suspension') return
    if (
      /^(Steering rack|Steering intermediate|Inner tie|Outer tie|Tie rod|Electric steering|Cooling fin|Assist reduction|Pinion)/.test(
        name,
      )
    )
      return
    if (
      /^(Rear SE|Rubber spring|Rear spring|Gas damper|Damper|Dust cover|Upper shock|Shock retaining|Lower shock)/.test(
        name,
      )
    )
      return
    geometry.scale(1000, 1000, 1000)
    geometry.computeBoundingBox()
    const { x, y, z } = geometry.boundingBox.getCenter(new T.Vector3())
    const i = Number(x > 0)
    const { carrier, shaft, arm, upper, trailing, studs } = ends[i][Number(z > 0)]
    let target = frames[i]
    if (/^(Half-shaft|Vibration damper|CV joint|Gaiter band|Shaft clip)/.test(name)) target = shaft
    else if (/^(Wheel stud|Hub flange|Axle nut)/.test(name)) target = studs
    else if (/^(Hub |Ball joint|Bearing carrier|Wheel |Axle |Dust seal|Outer CV|Steering arm)/.test(name))
      target = carrier
    else if (name === 'Trailing arm') target = trailing
    else if (/^(Rear lateral|Front lower|Pivot eye|Control arm|Bushing sleeve)/.test(name))
      target = Math.abs(z) > 650 ? carrier : x > 0 && x < 1000 ? trailing : y > 399 ? upper : arm
    target.add(color, geometry)
  }
  if (!frames[0].ready) addUnderpinnings(register)
  for (const s of [-1, 1]) {
    for (const x of [1361, 1445]) frames[1].rod(cast, [x, 303, 332 * s], [x, 490, 332 * s], 16)
    frames[1].rod(bright, [1340, 490, 332 * s], [1466, 490, 332 * s], 9)
  }
  frames.forEach((frame) => frame.finish())
  return ends.map((axle) => {
    axle.forEach((corner) => corner.finish())
    return (seconds, active, roll) =>
      axle.forEach((c, i) => {
        // Successive bumps, with the two wheels out of phase.
        const phase = seconds * 3.5 + i * 1.2
        c.update(active ? 27 * Math.sin(phase) + 7 * Math.sin(2 * phase) : 0, roll)
      })
  })
}
