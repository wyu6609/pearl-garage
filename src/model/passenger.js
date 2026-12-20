import * as T from 'three'
import { panels } from '../inspection.js'
import { ease } from '../rack.js'
import { aboardAt, helloAt, ridePanels } from '../ride.js'
import { passengerLife } from './passengerLife.js'
import { position, footfall } from './passengerWalk.js'
import {
  makePassengerBody,
  standingHip,
  thighLength,
  shinLength,
  upperScale,
} from './passengerBody.js'
import { makePassengerHead } from './passengerHead.js'
import { makeHelmets } from './helmets.js'

const { sin, cos, PI } = Math
const { lerp, clamp } = T.MathUtils
const vec = (...args) => new T.Vector3(...args)
const down = vec(0, -1, 0),
  up = vec(0, 1, 0),
  hinge = vec(...panels.frontRight.pivot)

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
  const feet = [vec(), vec()]
  const group = new T.Group()
  group.name = 'Cycling companion'
  group.add(root, ...helmets)
  body.add(group)
  const solve = solver()
  const temp = vec(),
    aim = vec(),
    pole = vec(),
    dock = vec()
  const inverse = new T.Quaternion(),
    back = new T.Quaternion(),
    hand = new T.Quaternion(),
    dest = new T.Quaternion()
  const angle = new T.Euler(0, 0, 0, 'YXZ')
  const grip = [0, 0]
  const palms = [vec(), vec()]
  const turn = (q, yaw, pitch = 0, tilt = 0) => q.setFromEuler(angle.set(tilt, yaw, pitch))
  const cargo = [vec(1.923, 0.75, 0.187), vec(1.923, 0.75, -0.187)]
  function pose(time, drive, stowed = false, route) {
    root.visible = time > 0
    group.visible = root.visible || stowed
    if (!root.visible) {
      // The same pair stays on the cargo floor, including instant removal.
      if (stowed)
        helmets.forEach((helmet, i) => {
          helmet.position.copy(cargo[i])
          helmet.rotation.set(0, 0, 0)
          helmet.userData.carry(0)
        })
      return
    }
    const leaving = time > aboardAt
    const t = leaving ? time - aboardAt : time
    const S = (a, b) => ease(t, a, b)
    const band = (a, b, c, d) => S(a, b) * (1 - S(c, d))
    const riding = time === aboardAt && drive
    const life = passengerLife(riding)
    const { raise, sweep, comb, breathe } = life
    const [x, z, yaw] = position(t, leaving, route)
    const walk = leaving ? S(4.34, 4.99) : 1 - S(2.02, 2.67) + band(3.67, 4.18, 6.12, 6.64)
    const angles = feet.map((f, i) => footfall(i, t, leaving, f, route))
    // Derive the opposing arm swing and weight shift from the actual feet.
    // This also brings the shoulders to rest as the last shoe plants.
    const separation = (feet[0].x - feet[1].x) * cos(yaw) - (feet[0].z - feet[1].z) * sin(yaw)
    const stride = clamp(separation / 0.64, -1, 1) * walk
    const swing = clamp((feet[1].y - feet[0].y) / 0.058, -1, 1) * walk
    const bend = leaving ? 0 : band(2.48, 3.12, 3.41, 3.92)
    const hello = leaving ? 0 : band(6.33, 6.77, 7.28, 7.8)
    const greetingSmile = leaving ? 0 : band(6.28, 6.73, 7.28, 7.91)
    // The wrist leads the two small arcs. The fingers and elbow follow
    // on slightly different beats before she turns to the door.
    const wavePhase = (t - helloAt) * 12.5
    const flutter = sin(wavePhase) * (0.34 + 0.66 * band(6.59, 6.86, 7.12, 7.49))
    const reach = leaving ? 0 : band(7.59, 7.97, 8.22, 8.59)
    const duck = leaving ? band(1.5, 2.19, 2.36, 2.99) : band(8.6, 9.16, 9.4, 9.84)
    const sit = leaving ? 1 - S(1.9, 2.96) : S(8.97, 9.78)
    const seated = leaving ? 1 - S(1.47, 2.64) : S(9.4, 9.88)
    const pull = leaving ? band(0.57, 0.99, 1.53, 1.9) : band(9.67, 10.02, 10.34, 10.84)
    const push = leaving ? band(3.02, 3.68, 4.04, 4.39) : 0
    const unbuckle = leaving ? band(0.03, 0.27, 0.39, 0.76) : 0
    const belt = leaving ? 1 - S(0.27, 0.85) : S(10.47, 11.23)
    const door = ridePanels(time).frontRight
    // Rest on the supporting leg for the greeting, with a slight
    // counter-tilt at the shoulders instead of a locked, upright pose.
    const settle = leaving ? 0 : band(6.19, 6.71, 7.38, 7.93)
    const sway = 0.02 * swing + 0.029 * settle
    const hipX = x + sway * sin(yaw),
      hipZ = z + sway * cos(yaw)
    let hipY =
      lerp(standingHip - 0.004, 0.678, sit) -
      0.016 * settle -
      0.01 * walk -
      0.022 * stride * stride -
      0.082 * bend -
      0.04 * reach -
      (leaving ? 0.074 : 0.097) * duck
    if (walk || (leaving && t > 2.4)) {
      // Settle onto the supporting leg instead of stretching it or letting
      // the shoe slide towards the pelvis at the ends of long strides.
      feet.forEach((f, i) => {
        const side = i ? -0.083 : 0.083
        const dx = f.x - hipX - side * sin(yaw),
          dz = f.z - hipZ - side * cos(yaw)
        const length = thighLength + shinLength - 0.002
        hipY = Math.min(hipY, f.y + Math.sqrt(Math.max(0.25, length * length - dx * dx - dz * dz)))
      })
    }
    root.position.set(hipX, hipY, hipZ)
    root.rotation.y = yaw
    spine.rotation.set(
      -0.14 * duck - 0.226 * pull + 0.059 * hello + 0.021 * swing + life.lean,
      0.054 * stride + 0.22 * reach - 0.19 * pull + 0.12 * push + life.twist,
      0.024 * settle +
        0.028 * walk +
        0.53 * bend +
        0.14 * reach +
        0.39 * duck -
        0.126 * seated +
        0.232 * pull +
        0.31 * push +
        0.015 * breathe +
        0.048 * raise,
      'YXZ',
    )
    neck.rotation.set(
      0.107 * hello + 0.008 * stride + life.tilt,
      -0.21 * hello +
        0.33 * bend +
        life.yaw +
        (leaving
          ? -0.34 * band(0.32, 1.05, 1.64, 2.7) + 0.21 * push
          : 0.22 * seated * (1 - S(10.12, 11.32))),
      0.075 * seated +
        0.156 * bend +
        0.05 * duck +
        -0.084 * hello +
        0.063 * hello * sin((t - helloAt) * 6) -
        0.024 * walk -
        0.13 * push +
        0.018 * breathe +
        life.pitch,
      'YXZ',
    )
    const blink = riding ? life.blink : 1 - ease(Math.abs((time % 3.8) - 1.79), 0.015, 0.102)
    face.userData.blink(Math.max(blink, 0.094 * (greetingSmile + life.smile)), life.eyes)
    const word = time - helloAt
    const mouth = (a, b, c) => ease(word, a, b) * (1 - ease(word, b, c))
    face.userData.speak(
      0.67 * mouth(0.071, 0.205, 0.402),
      0.082 * mouth(0.05, 0.098, 0.169),
      0.85 * greetingSmile + life.smile,
    )
    face.userData.motion?.(0.24 * stride + 0.14 * hello + life.sway, seated, life.tuck)
    inverse.copy(root.quaternion).invert()
    back.copy(spine.quaternion).invert().multiply(inverse)
    for (let i = 0; i < 2; i++) {
      const { hip, knee, ankle, shoulder, elbow, wrist } = limbs[i]
      const side = i ? -1 : 1
      const foot = feet[i]
      const [heading, tilt] = angles[i]
      // On departure, swing the outside foot down first. The second foot
      // clears the sill as she transfers her weight and stands up.
      const lift = leaving
        ? i
          ? 1 - S(1.55, 2.41)
          : 1 - S(2.17, 2.96)
        : i
          ? S(9.12, 9.85)
          : S(8.81, 9.43)
      const arc = sin(PI * lift)
      if (!leaving && i) {
        // Take a short step up alongside the sill before bringing the
        // outer knee in. Keep the outside shoe behind the open front door.
        const pivot = S(8.79, 9.14)
        foot.lerp(temp.set(-0.096, 0.071, -1.189), pivot)
        foot.y += 0.084 * sin(PI * pivot)
      }
      foot.lerp(temp.set(-0.615, 0.509, -0.394 + side * 0.088), lift)
      foot.x -= 0.061 * arc
      foot.y += 0.263 * arc
      // Swing past the door sill before lowering the outside shoe.
      if (leaving) foot.y += (i ? 0.102 : 0.153) * arc * (1 - lift)
      aim.copy(foot).sub(root.position).applyQuaternion(inverse)
      turn(dest, (heading - yaw) * (1 - lift), tilt - 0.22 * lift - 0.29 * arc)
      knee.position.y = -lerp(thighLength, 0.358, seated)
      ankle.position.y = -lerp(shinLength, 0.251, seated)
      pole.set(aim.y, -aim.x, 0.036 * side)
      if (i)
        pole.lerp(
          temp.set(-0.68, 0.07, -0.44),
          leaving ? band(1.52, 1.88, 2.22, 2.58) : band(8.9, 9.24, 9.59, 9.87),
        )
      pole.lerp(temp.set(-0.378, 0.13, 0.043 * side), seated)
      solve(hip, knee, ankle, aim, pole, dest)

      // A carried strap is the hand target. Lower the shells across the
      // sill independently, then leave each one resting on the cargo floor.
      const delay = i * 0.155
      const liftBag = ease(time, 1.91 + delay, 2.61 + delay)
      const deposit = ease(time, 2.58 + delay, 3.115 + delay)
      const release = ease(time, 3.14 + delay, 3.42 + delay)
      const carrying = 1 - release
      const helmet = helmets[i]
      const hang = -side * 0.068 * stride
      dock
        .set(-0.181 + hang, 0.036 - 0.014 * swing * side, side * 0.282)
        .applyQuaternion(root.quaternion)
        .add(root.position)
      // Lift before reaching forward, so the rim clears the painted bumper.
      dock.y = lerp(dock.y, 1.132, ease(time, 1.61 + delay, 2.135 + delay))
      dock.lerp(temp.set(2.175, 1.132, side * 0.224), liftBag)
      dock.lerp(temp.set(1.923, 0.98, side * 0.187), deposit)
      dock.y += 0.038 * sin(PI * deposit)
      const idleX = -0.059 - 0.113 * stride * side
      aim.set(idleX, -0.123 + 0.024 * Math.abs(stride), side * 0.18)
      aim.lerp(temp.set(-0.29 + 0.009 * life.settle * side, 0.17, side * 0.055), sit)
      if (!i) {
        aim.lerp(temp.set(-0.102, -0.106, 0.15), settle)
        aim.lerp(temp.set(-0.02, 0.033, 0.17), unbuckle)
      }
      const wave = i ? hello : 0
      aim.lerp(
        temp.set(-0.18, 0.626 + 0.009 * flutter, side * (0.209 + 0.015 * sin(wavePhase - 0.47))),
        wave,
      )
      const brush = i ? 0 : raise
      if (brush) {
        // Track the moving temple in head space, then arc out around the
        // chest and cheek on the way up and down.
        temp
          .set(
            -0.026 + 0.049 * sweep - 0.048 * comb,
            0.002 - 0.038 * sweep - 0.124 * comb,
            0.109 + 0.027 * sweep + 0.016 * comb,
          )
          .add(face.position)
          .applyQuaternion(neck.quaternion)
          .add(neck.position)
          .multiplyScalar(upperScale)
          .applyQuaternion(spine.quaternion)
        const pass = sin(brush * PI)
        aim.lerp(temp, brush)
        aim.x -= 0.033 * pass
        aim.z += 0.156 * pass
      }
      aim.applyQuaternion(root.quaternion).add(root.position)
      const letGo = ease(time, 3.24 + delay, 3.78 + delay)
      aim.lerp(dock, 1 - letGo)
      aim.y += 0.09 * sin(PI * letGo)
      const handle = i ? pull + push : reach
      if (handle) {
        if (push) temp.set(0.137, 1.18, -0.9)
        else if (i) temp.set(-0.559, 0.928, -0.675)
        else temp.set(0.046, 1.048, -0.929)
        temp
          .sub(hinge)
          .applyAxisAngle(up, panels.frontRight.angle * door)
          .add(hinge)
        aim.lerp(temp, handle)
      }
      turn(hand, yaw + side * 1.2, -0.08 - 0.06 * stride)
      hand.slerp(turn(dest, yaw + side * 0.18, -0.89), 1 - letGo)
      hand.slerp(turn(dest, yaw - side * 0.55, -1.62), sit)
      if (!i) hand.slerp(turn(dest, yaw, -0.55), unbuckle)
      hand.slerp(
        turn(dest, yaw + 0.16, -PI + 0.23 + 0.072 * sin(wavePhase - 0.26), 0.35 * flutter - 0.08),
        wave,
      )
      hand.slerp(turn(dest, panels.frontRight.angle * door + side * 1.3, -1.43), handle)
      if (brush) {
        turn(dest, -PI / 2, -PI + 0.48, -0.67 - 0.45 * sweep)
          .premultiply(neck.quaternion)
          .premultiply(spine.quaternion)
        hand.slerp(dest, brush)
      }
      aim
        .add(temp.set(0, 0.076 * upperScale, 0).applyQuaternion(hand))
        .sub(root.position)
        .applyQuaternion(back)
        .multiplyScalar(1 / upperScale)
      hand.premultiply(back)
      pole.set(0.56, -0.86, side * 0.25)
      pole.lerp(temp.set(-0.028, -1, side * 0.56), wave)
      pole.lerp(temp.set(0.16, -1, side * 0.1), sit)
      if (brush) pole.lerp(temp.set(-0.23, -1, 0.68), brush)
      solve(shoulder, elbow, wrist, aim, pole, hand)
      grip[i] = Math.max(
        carrying * 0.94,
        handle * 0.72,
        (0.18 - 0.126 * brush + 0.028 * life.settle) * sit,
        (0.11 + 0.079 * sin(wavePhase - 0.64)) * wave,
        0.085 * walk,
      )
      // While walking, let a fully extended arm limit the grip position.
      // This also keeps the helmet and hand together on every sub-frame.
      const palm = palms[i]
        .set(0, -0.076, 0)
        .applyQuaternion(wrist.quaternion)
        .add(wrist.position)
        .applyQuaternion(elbow.quaternion)
        .add(elbow.position)
        .applyQuaternion(shoulder.quaternion)
        .add(shoulder.position)
        .multiplyScalar(upperScale)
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
      if (deposit === 1) helmet.position.copy(cargo[i])
      else helmet.position.copy(palm).sub(temp.set(0, 0.23, 0).applyQuaternion(helmet.quaternion))
    }
    updateCloth(seated, stride, time, grip, belt)
  }
  return { group, root, face, helmets, left, right, palms, pose }
}
