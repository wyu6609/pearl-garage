import * as T from 'three'
import { panels } from '../inspection.js'
import { ease } from '../rack.js'
import { helloAt, ridePanels, steps } from '../ride.js'
import { makePassengerBody } from './passengerBody.js'
import { makePassengerHead } from './passengerHead.js'
import { makeHelmets } from './helmets.js'

const { sin, cos, PI } = Math
const { lerp, clamp } = T.MathUtils
const vec = (...args) => new T.Vector3(...args)
const down = vec(0, -1, 0),
  up = vec(0, 1, 0),
  hinge = vec(...panels.frontRight.pivot)

// Hip path in Pearl's local frame. Approach from the far side, pivot toward
// the cargo floor, then round the passenger quarter clear of the liftgate.
const marks = [
  [0, 3.71, 6.22, -1.42],
  [1.24, 3.23, 3.08, -1.41],
  [1.94, 2.92, 1.35, -1.27],
  [2.29, 2.65, 0.55, -0.96],
  [2.7, 2.476, 0, 0],
  [3.62, 2.476, 0, 0],
  [3.98, 2.53, -0.25, -1.14],
  [4.42, 2.54, -1.08, -1.05],
  [4.78, 2.08, -1.45, -0.2],
  [5.37, 0.97, -1.42, 0],
  [5.85, 0.46, -1.4, -1.21],
  [6.67, 0.46, -1.4, -1.21],
  [7.14, 0.289, -1.28, 0.5],
  [7.52, 0.323, -1.44, 0.35],
  [7.97, 0.125, -1.28, 0.54],
  [8.38, -0.045, -1.07, 0.47],
  [8.84, -0.156, -0.53, 0.125],
  [9.08, -0.18, -0.394, 0],
]
function location(t) {
  if (t >= marks.at(-1)[0]) return marks.at(-1).slice(1)
  let i = 0
  while (t > marks[i + 1][0]) i++
  const start = marks[i],
    end = marks[i + 1],
    dt = end[0] - start[0],
    v = clamp((t - start[0]) / dt, 0, 1)
  const prev = marks[i - 1] || start,
    next = marks[i + 2] || end
  return [1, 2, 3].map((k) => {
    const from = start[k],
      to = end[k]
    const speed = (a, b, c) =>
      (c[k] - b[k]) * (b[k] - a[k]) > 0 ? (c[k] - a[k]) / (c[0] - a[0]) : 0
    return (
      lerp(from, to, v * v * (3 - 2 * v)) +
      v * (1 - v) * dt * ((1 - v) * speed(prev, start, end) - v * speed(start, end, next))
    )
  })
}

// Each foot stays on its planted print until toe-off. Separate the two
// standing positions so she can bend her knees while setting the helmets down.
function prints(side) {
  const track = steps.filter((_, i) => i % 2 === (side === 1 ? 0 : 1))
  return track.map((at) => {
    const plant = at === 2.39 || at === 2.67 ? 2.7 : at === 5.62 || at === 5.86 ? 5.85 : at + 0.105
    let [x, z, yaw] = location(plant)
    const spread = side * (plant === 2.7 ? 0.135 : 0.095)
    x += spread * sin(yaw)
    z += spread * cos(yaw)
    if (at === 7.06) {
      x = 0.202
      z = -1.158
      yaw = 0.43
    }
    if (at === 7.59) {
      x = 0.147
      z = -1.451
      yaw = 0.19
    }
    if (at === 8.07) {
      x = 0.033
      z = -1.144
      yaw = 0.42
    }
    return { at, foot: vec(x, 0.071, z), yaw }
  })
}
function footfall(track, t, foot) {
  let k = 0
  while (k < track.length - 1 && t >= track[k + 1].at) k++
  const p = track[k],
    q = track[k + 1] || p
  const flight = q.at < 2.8 ? 0.424 : 0.369
  const swing = p === q ? 0 : clamp((t - q.at + flight) / flight, 0, 1)
  const stride = Math.min(1, p.foot.distanceTo(q.foot))
  const lift = sin(PI * swing) * stride
  foot.lerpVectors(p.foot, q.foot, ease(swing))
  foot.y += 0.168 * lift
  return [lerp(p.yaw, q.yaw, ease(swing)), 0.305 * lift * (1 - 1.56 * swing)]
}

// Two-bone solver. The end joint has an independent orientation for the
// shoe or the hand. All targets and bend directions are in parent space.
function solver() {
  const direction = vec(),
    joint = vec(),
    distal = vec()
  const a = new T.Quaternion(),
    b = new T.Quaternion()
  return function solve(first, second, third, target, pole, end) {
    const l1 = -second.position.y,
      l2 = -third.position.y
    direction.subVectors(target, first.position)
    const length = clamp(direction.length(), Math.abs(l1 - l2) + 0.0001, l1 + l2 - 0.00001)
    direction.normalize()
    const along = (length * length + l1 * l1 - l2 * l2) / (2 * length)
    joint
      .copy(pole)
      .addScaledVector(direction, -direction.dot(pole))
      .normalize()
      .multiplyScalar(Math.sqrt(Math.max(0, l1 * l1 - along * along)))
      .addScaledVector(direction, along)
    distal.copy(direction).multiplyScalar(length).sub(joint).normalize()
    a.setFromUnitVectors(down, joint.normalize())
    b.setFromUnitVectors(down, distal)
    first.quaternion.copy(a)
    second.quaternion.copy(a.invert()).multiply(b)
    third.quaternion.copy(b.invert()).multiply(end)
  }
}

export function makePassenger(body) {
  const face = makePassengerHead()
  const { root, spine, neck, left, right, updateCloth } = makePassengerBody(face)
  const helmets = makeHelmets()
  const limbs = [left, right]
  const tracks = [prints(1), prints(-1)]
  const group = new T.Group()
  group.name = 'Cycling companion'
  group.add(root, ...helmets)
  body.add(group)
  const solve = solver()
  const temp = vec(),
    aim = vec(),
    pole = vec(),
    dock = vec(),
    foot = vec()
  const inverse = new T.Quaternion(),
    back = new T.Quaternion(),
    hand = new T.Quaternion(),
    dest = new T.Quaternion()
  const angle = new T.Euler(0, 0, 0, 'YXZ')
  const grip = [0, 0]
  const palms = [vec(), vec()]
  const turn = (q, yaw, pitch = 0, tilt = 0) => q.setFromEuler(angle.set(tilt, yaw, pitch))
  function pose(t, drive) {
    group.visible = t > 0
    if (!group.visible) return
    const S = (a, b) => ease(t, a, b)
    const band = (a, b, c, d) => S(a, b) * (1 - S(c, d))
    const clock = drive && !drive.reduced ? drive.elapsed : 0
    const [x, z, yaw] = location(t)
    const run = 1 - S(2.16, 2.68),
      walk = band(3.68, 4.17, 5.37, 5.91)
    const phase = ((t - 0.58) * PI) / 0.3,
      next = ((t - 3.96) * PI) / 0.28
    const stride = run * cos(phase) + walk * cos(next)
    const swing = run * sin(phase) + walk * sin(next)
    const bend = band(2.48, 3.12, 3.41, 3.92)
    const hello = band(5.59, 5.98, 6.53, 6.96)
    const reach = band(6.79, 7.17, 7.42, 7.79)
    const duck = band(7.8, 8.36, 8.6, 9.04)
    const sit = S(8.17, 8.98),
      seated = S(8.6, 9.08)
    const pull = band(8.87, 9.22, 9.54, 10.04)
    const belt = S(9.67, 10.43)
    const door = ridePanels(t).frontRight
    const breathe = sin(clock * 1.7)
    const glance = drive?.intro
      ? ease(drive.intro.time, 2.4, 4.5)
      : clock
        ? ease(clock % 17, 1.1, 1.8) * (1 - ease(clock % 17, 3.7, 4.45))
        : 0
    const hipY =
      0.858 -
      0.046 * run -
      0.023 * walk -
      0.037 * stride * stride -
      0.061 * bend -
      0.035 * reach -
      0.171 * duck -
      0.139 * sit
    root.position.set(x, hipY, z + 0.014 * swing)
    root.rotation.y = yaw
    spine.rotation.set(
      -0.16 * duck - 0.202 * pull + 0.031 * hello,
      0.075 * stride + 0.22 * reach - 0.19 * pull,
      0.146 * run +
        0.076 * walk +
        0.49 * bend +
        0.14 * reach +
        0.45 * duck -
        0.126 * seated +
        0.204 * pull +
        0.006 * breathe,
      'YXZ',
    )
    neck.rotation.set(
      0.085 * hello + 0.011 * stride,
      -0.21 * hello +
        0.33 * bend +
        0.46 * glance +
        0.061 * sin(clock * 0.8) +
        0.22 * seated * (1 - S(9.32, 10.52)),
      0.075 * seated +
        0.156 * bend +
        0.05 * duck +
        0.108 * hello * sin((t - 5.94) * 6) -
        0.09 * run -
        0.045 * walk +
        0.014 * breathe,
      'YXZ',
    )
    const blink = 1 - ease(Math.abs(((t + clock) % 3.8) - 1.79), 0.015, 0.102)
    face.userData.blink(blink)
    const word = t - helloAt
    const mouth = (a, b, c) => ease(word, a, b) * (1 - ease(word, b, c))
    face.userData.speak(
      0.71 * mouth(0.015, 0.15, 0.28) + 0.52 * mouth(0.33, 0.425, 0.58),
      0.17 * mouth(0.22, 0.25, 0.31),
    )
    face.userData.motion?.(0.82 * stride + 0.14 * hello + 0.06 * breathe, seated)
    inverse.copy(root.quaternion).invert()
    back.copy(spine.quaternion).invert().multiply(inverse)
    for (let i = 0; i < 2; i++) {
      const { hip, knee, ankle, shoulder, elbow, wrist } = limbs[i]
      const side = i ? -1 : 1
      const [heading, tilt] = footfall(tracks[i], t, foot)
      const lift = i ? S(8.32, 9.05) : S(8.01, 8.63)
      const arc = sin(PI * lift)
      if (i) {
        // Take a short step up alongside the sill before bringing the
        // outer knee in. Keep the outside shoe behind the open front door.
        const pivot = S(7.99, 8.34)
        foot.lerp(temp.set(-0.096, 0.071, -1.189), pivot)
        foot.y += 0.084 * sin(PI * pivot)
      }
      foot.lerp(temp.set(-0.615, 0.509, -0.394 + side * 0.088), lift)
      foot.x -= 0.061 * arc
      foot.y += 0.249 * arc
      aim.copy(foot).sub(root.position).applyQuaternion(inverse)
      turn(dest, (heading - yaw) * (1 - lift), tilt - 0.22 * lift - 0.29 * arc)
      knee.position.y = -0.405 + 0.047 * seated
      ankle.position.y = -0.389 + 0.138 * seated
      pole.set(aim.y, -aim.x, 0.036 * side)
      if (i) pole.lerp(temp.set(-0.68, 0.07, -0.44), band(8.1, 8.44, 8.79, 9.07))
      pole.lerp(temp.set(-0.378, 0.13, 0.043 * side), seated)
      solve(hip, knee, ankle, aim, pole, dest)

      // A carried strap is the hand target. Lower the shells across the
      // sill independently, then leave each one resting on the cargo floor.
      const delay = i * 0.155
      const liftBag = S(1.91 + delay, 2.61 + delay)
      const deposit = S(2.58 + delay, 3.115 + delay)
      const release = S(3.14 + delay, 3.42 + delay)
      const carrying = 1 - release
      const helmet = helmets[i]
      const hang = -side * 0.094 * stride
      dock
        .set(-0.181 + hang, 0.036 - 0.026 * swing * side, side * 0.31)
        .applyQuaternion(root.quaternion)
        .add(root.position)
      // Lift before reaching forward, so the rim clears the painted bumper.
      dock.y = lerp(dock.y, 1.132, S(1.61 + delay, 2.135 + delay))
      dock.lerp(temp.set(2.175, 1.132, side * 0.224), liftBag)
      dock.lerp(temp.set(1.923, 0.98, side * 0.187), deposit)
      dock.y += 0.038 * sin(PI * deposit)
      const idleX = -0.076 - 0.104 * stride * side
      aim.set(idleX, -0.09 + 0.035 * Math.abs(stride), side * (0.225 + Math.abs(stride) * 0.045))
      aim.lerp(temp.set(-0.29, 0.138, side * 0.062), sit)
      const wave = i ? hello : 0
      aim.lerp(temp.set(-0.204, 0.678, side * (0.294 + 0.042 * sin((t - 6) * 14))), wave)
      aim.applyQuaternion(root.quaternion).add(root.position)
      const letGo = S(3.24 + delay, 3.78 + delay)
      aim.lerp(dock, 1 - letGo)
      aim.y += 0.09 * sin(PI * letGo)
      const handle = i ? pull : reach
      if (handle) {
        if (i) temp.set(-0.559, 0.928, -0.675)
        else temp.set(0.046, 1.048, -0.929)
        temp
          .sub(hinge)
          .applyAxisAngle(up, panels.frontRight.angle * door)
          .add(hinge)
        aim.lerp(temp, handle)
      }
      turn(hand, yaw + side * 1.2, -0.08 - 0.06 * stride)
      hand.slerp(turn(dest, yaw + side * 0.18, -0.89), 1 - letGo)
      hand.slerp(turn(dest, yaw + side * 1.38, -1.39), sit)
      hand.slerp(turn(dest, yaw, -PI + 0.12, 0.35 * sin((t - 5.94) * 14)), wave)
      hand.slerp(turn(dest, panels.frontRight.angle * door + side * 1.3, -1.43), handle)
      aim
        .add(temp.set(0, 0.076, 0).applyQuaternion(hand))
        .sub(root.position)
        .applyQuaternion(back)
      hand.premultiply(back)
      pole.set(0.56, -0.86, side * 0.39)
      pole.lerp(temp.set(-0.085, -1, side * 1.2), wave)
      pole.lerp(temp.set(0.16, -1, side * 0.2), sit)
      solve(shoulder, elbow, wrist, aim, pole, hand)
      grip[i] = Math.max(carrying * 0.94, handle * 0.72, 0.22 * sit)
      // While running, let a fully extended arm limit the grip position.
      // This also keeps the helmet and hand together on every sub-frame.
      const palm = palms[i]
        .set(0, -0.076, 0)
        .applyQuaternion(wrist.quaternion)
        .add(wrist.position)
        .applyQuaternion(elbow.quaternion)
        .add(elbow.position)
        .applyQuaternion(shoulder.quaternion)
        .add(shoulder.position)
        .applyQuaternion(spine.quaternion)
        .applyQuaternion(root.quaternion)
        .add(root.position)
      helmet.userData.carry(carrying)
      helmet.rotation.set(
        0.096 * swing * (1 - liftBag),
        yaw * (1 - liftBag),
        ((0.16 * hang) / 0.094) * (1 - liftBag),
        'YXZ',
      )
      if (deposit === 1) helmet.position.set(1.923, 0.75, side * 0.187)
      else helmet.position.copy(palm).sub(temp.set(0, 0.23, 0).applyQuaternion(helmet.quaternion))
    }
    updateCloth(seated, stride, t + clock, grip, belt)
  }
  return { group, root, face, helmets, left, right, palms, pose }
}
