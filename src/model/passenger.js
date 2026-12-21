import * as T from 'three'
import { panels } from '../inspection.js'
import { ease } from '../rack.js'
import { aboardAt, approachTime, ridePanels } from '../ride.js'
import { passengerLife } from './passengerLife.js'
import { position, footfall } from './passengerWalk.js'
import {
  makePassengerBody,
  standingHip,
  thighLength,
  shinLength,
  upperScale,
} from './passengerBody.js'
import { makePassengerPhone, phoneRoll } from './passengerPhone.js'
import { makePassengerHead } from './passengerHead.js'
import { makeHelmets } from './helmets.js'

const { sin, cos, PI } = Math
const { lerp, clamp } = T.MathUtils
const vec = (...args) => new T.Vector3(...args)
const down = vec(0, -1, 0),
  up = vec(0, 1, 0),
  hinge = vec(...panels.frontRight.pivot),
  rearHinge = vec(...panels.rearRight.pivot)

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
  root.updateMatrixWorld(true)
  face.userData.bindHair(neck, spine)
  const phone = makePassengerPhone(left.wrist)
  const phoneAngle = new T.Euler(0, 0, 0, 'YZX')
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
  const rearSeat = [vec(0.69, 0.716, -0.31), vec(0.69, 0.714, -0.551)]
  const palmFlip = new T.Quaternion().setFromAxisAngle(up, PI)
  let lastSeated
  function pose(time, motion, rideHeight = 0) {
    const leaving = time > aboardAt
    group.visible = time > 0
    for (const helmet of helmets) helmet.visible = group.visible
    if (!group.visible) {
      lastSeated = null
      return
    }
    const t = leaving ? time - aboardAt : time - approachTime
    // Retrace the loading arc at a gentler pace. The near strap comes up
    // first, clearing room for the far shell to pass through the doorway.
    const gear = leaving ? (8.785 - t) / 1.3 : t
    const S = (a, b) => ease(t, a, b)
    const band = (a, b, c, d) => S(a, b) * (1 - S(c, d))
    const riding = time === aboardAt && motion
    let life = passengerLife(riding)
    if (riding) lastSeated = life
    else if (leaving && t < 0.42 && lastSeated) {
      // Bring a raised hand back down as she starts to unbuckle.
      const weight = 1 - S(0, 0.42)
      life = { ...lastSeated }
      for (const key in life) life[key] *= weight
      life.feed = lastSeated.feed
      life.liftPhone *= weight
    } else lastSeated = null
    const { raise, sweep, comb, breathe, play, curl, cheek, palmUp, adjust } = life
    const { reachPhone, liftPhone, swipe } = life
    const holding = ease(liftPhone, 0, 0.18)
    phone(liftPhone > 0.013, life.feed)
    const [x, z, yaw] = position(t, leaving)
    const walk = leaving
      ? band(4.34, 4.78, 5.8, 6.52) + S(7.47, 8.13)
      : 1 - S(0.49, 0.97) + band(1.84, 2.2, 2.69, 3.01)
    const angles = feet.map((f, i) => footfall(i, t, leaving, f))
    // Derive the opposing arm swing and weight shift from the actual feet.
    // This also brings the shoulders to rest as the last shoe plants.
    const separation = (feet[0].x - feet[1].x) * cos(yaw) - (feet[0].z - feet[1].z) * sin(yaw)
    const stride = clamp(separation / 0.64, -1, 1) * walk
    const swing = clamp((feet[1].y - feet[0].y) / 0.058, -1, 1) * walk
    const bend = ease(gear, 0.6, 1.36) * (1 - ease(gear, 1.7, 2.12))
    const openRear = leaving ? band(4.76, 5.14, 5.58, 5.86) : 0
    const closeRear = leaving ? band(8.39, 8.76, 8.9, 9.24) : 0
    const reach = leaving ? 0 : band(2.63, 2.97, 3.21, 3.59)
    const duck = leaving ? band(1.5, 2.19, 2.36, 2.99) : band(3.67, 4.23, 4.47, 4.91)
    const sit = leaving ? 1 - S(1.9, 2.96) : S(4.04, 4.85)
    const seated = leaving ? 1 - S(1.47, 2.64) : S(4.47, 4.95)
    const pull = leaving ? band(0.57, 0.99, 1.53, 1.9) : band(4.62, 4.91, 5.24, 5.67)
    const push = leaving ? band(3.02, 3.68, 4.04, 4.39) : 0
    const unbuckle = leaving ? band(0.03, 0.27, 0.39, 0.76) : 0
    const belt = leaving ? 1 - S(0.27, 0.85) : S(5.24, 5.86)
    const { frontRight: door, rearRight: rearDoor } = ridePanels(time)
    const sway = 0.02 * swing
    const hipX = x + sway * sin(yaw),
      hipZ = z + sway * cos(yaw) - 0.094 * bend
    let hipY =
      lerp(standingHip - 0.004, 0.678, sit) -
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
    // This rig lives in body space. Keep the walk at street level, bending
    // the knees to reach a lowered doorway before sitting on the cushion.
    const crouch = Math.max(duck, bend, 0.5 * Math.max(reach, push, openRear, closeRear))
    hipY -= (rideHeight - Math.min(0, rideHeight) * crouch) * (1 - sit)
    root.position.set(hipX, hipY, hipZ)
    root.rotation.y = yaw
    spine.rotation.set(
      -0.14 * duck - 0.226 * pull + 0.021 * swing + life.lean,
      0.054 * stride + 0.22 * reach - 0.19 * pull + 0.12 * push + life.twist,
      0.028 * walk +
        0.84 * bend +
        0.14 * reach +
        0.39 * duck -
        0.126 * seated +
        0.232 * pull +
        0.31 * push +
        0.21 * openRear +
        0.14 * closeRear +
        life.leanForward +
        0.015 * breathe +
        0.048 * raise,
      'YXZ',
    )
    neck.rotation.set(
      0.008 * stride + life.tilt,
      0.16 * bend +
        life.yaw +
        (leaving
          ? -0.34 * band(0.32, 1.05, 1.64, 2.7) +
            0.21 * push +
            0.36 * band(4.15, 4.58, 4.88, 5.22) -
            0.19 * openRear +
            0.17 * closeRear
          : 0.22 * seated * (1 - S(5.06, aboardAt - approachTime))),
      0.075 * seated +
        0.156 * bend +
        0.05 * duck -
        0.024 * walk -
        0.13 * push +
        0.018 * breathe +
        life.pitch,
      'YXZ',
    )
    const blink = riding ? life.blink : 1 - ease(Math.abs((time % 3.8) - 1.79), 0.015, 0.102)
    face.userData.blink(Math.max(blink, 0.094 * life.smile), life.eyes)
    face.userData.speak(0.28 * life.chuckle, 0, life.smile, life.annoyed)
    face.userData.motion?.(0.24 * stride + life.sway, seated, life.tuck, curl)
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
          ? S(4.19, 4.92)
          : S(3.88, 4.5)
      const arc = sin(PI * lift)
      if (!leaving && i) {
        // Take a short step up alongside the sill before bringing the
        // outer knee in. Keep the outside shoe behind the open front door.
        const pivot = S(3.86, 4.21)
        foot.lerp(temp.set(-0.096, 0.071, -1.189), pivot)
        foot.y += 0.084 * sin(PI * pivot)
      }
      foot.lerp(temp.set(-0.615, 0.509, -0.394 + side * 0.088), lift)
      foot.x -= 0.061 * arc
      foot.y += 0.263 * arc - rideHeight * (1 - lift)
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
          leaving ? band(1.52, 1.88, 2.22, 2.58) : band(3.97, 4.31, 4.66, 4.94),
        )
      pole.lerp(temp.set(-0.378, 0.13, 0.043 * side), seated)
      solve(hip, knee, ankle, aim, pole, dest)

      // Each shell passes through the rear passenger doorway, inner one
      // first. Hands follow the straps until the cushion takes the weight.
      const delay = i * 0.135
      const liftBag = ease(gear, 0.35 + delay, 0.94 + delay)
      const deposit = ease(gear, 0.94 + delay, 1.53 + delay)
      const carrying = 1 - ease(gear, 1.54 + delay, 1.74 + delay)
      const helmet = helmets[i]
      const hang = -side * 0.048 * stride
      dock
        .set(-0.114 + hang, 0.04, side * 0.258)
        .applyQuaternion(root.quaternion)
        .add(root.position)
      dock.lerp(temp.set(i ? 0.76 : 0.705, 1.145, i ? -1.18 : -0.873), liftBag)
      // Bow the inner helmet around the C-pillar on the way in and out.
      if (!i) dock.z -= 0.145 * sin(PI * liftBag)
      dock.lerp(temp.copy(rearSeat[i]).addScaledVector(up, 0.23), deposit)
      dock.y += 0.066 * sin(PI * deposit)
      const idleX = -0.059 - 0.113 * stride * side
      aim.set(idleX, -0.123 + 0.024 * Math.abs(stride), side * 0.18)
      aim.lerp(
        temp.set(
          -0.29 + 0.022 * life.settle * side + (i ? 0.08 : -0.025) * adjust,
          0.17 + 0.009 * life.breathe + 0.011 * sin(PI * adjust),
          side * (0.055 + 0.042 * adjust) + 0.018 * life.settle,
        ),
        sit,
      )
      if (!i) aim.lerp(temp.set(-0.02, 0.033, 0.17), unbuckle)
      // Track the cheek, temple and lock in head space. A change of gaze
      // should carry the fingers along instead of leaving a hand in midair.
      const gesture = i ? cheek : play + raise
      const strand = !i && gesture ? play / gesture : 0
      if (gesture) {
        if (i) temp.set(0.012, -0.05, -0.087)
        else
          temp.set(
            lerp(-0.026 + 0.049 * sweep - 0.048 * comb, -0.067 - 0.038 * curl, strand),
            lerp(0.002 - 0.038 * sweep - 0.124 * comb, -0.204 + 0.028 * curl, strand),
            lerp(0.109 + 0.027 * sweep + 0.016 * comb, 0.151 + 0.034 * curl, strand),
          )
        temp.add(face.position)
        dock.copy(temp)
        temp
          .applyQuaternion(neck.quaternion)
          .lerp(dock, strand)
          .add(neck.position)
          .multiplyScalar(upperScale)
          .applyQuaternion(spine.quaternion)
        const pass = sin(gesture * PI)
        aim.lerp(temp, gesture)
        aim.x -= (0.033 + 0.052 * strand) * pass
        aim.z += side * (i ? 0.07 : 0.156 - 0.069 * strand) * pass
      }
      if (i && palmUp) {
        // Keep the elbow inside the door and offer an open palm toward it.
        aim.lerp(temp.set(-0.195, 0.413, -0.248), palmUp)
        aim.x -= 0.042 * sin(PI * palmUp)
      }
      if (!i && reachPhone) {
        const arc = sin(PI * liftPhone)
        aim.lerp(
          temp.set(
            -0.074 - 0.121 * liftPhone - 0.064 * arc,
            0.095 + 0.259 * liftPhone + 0.008 * life.breathe + 0.006 * swipe,
            0.181 - 0.04 * liftPhone + 0.014 * life.settle,
          ),
          reachPhone,
        )
      }
      aim.applyQuaternion(root.quaternion).add(root.position)
      const letGo = ease(gear, 1.59 + delay, 1.95 + delay)
      aim.lerp(dock, 1 - letGo)
      // Keep the far elbow clear of the sloping rear jamb.
      aim.y += 0.23 * sin(PI * letGo)
      if (!i) aim.x -= 0.25 * sin(PI * letGo)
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
      const rearGrip = i ? openRear : closeRear
      if (rearGrip) {
        // Pull the exterior handle, then use the outside of the hand
        // carrying the light helmet to push the trailing edge shut.
        if (i) temp.set(1.01, 1.117, -0.92)
        else temp.set(1.18, 1.11, -0.977)
        temp
          .sub(rearHinge)
          .applyAxisAngle(up, panels.rearRight.angle * rearDoor)
          .add(rearHinge)
        aim.lerp(temp, rearGrip)
        if (i) aim.z -= 0.168 * sin(PI * openRear)
      }
      turn(hand, yaw + side * 1.2, -0.08 - 0.06 * stride)
      hand.slerp(turn(dest, yaw + side * 0.18, -0.89), 1 - letGo)
      hand.slerp(turn(dest, yaw - side * 0.55, -1.62), sit)
      if (i && palmUp) hand.slerp(turn(dest, yaw - 0.74, -2.03).multiply(palmFlip), palmUp)
      if (!i) hand.slerp(turn(dest, yaw, -0.55), unbuckle)
      hand.slerp(turn(dest, panels.frontRight.angle * door + side * 1.3, -1.43), handle)
      if (i && openRear)
        hand.slerp(turn(dest, panels.rearRight.angle * rearDoor + 1.57, -1.44), openRear)
      if (gesture) {
        turn(
          dest,
          (-side * PI) / 2 + 0.35 * curl,
          -PI + (i ? 0.115 : lerp(0.48, 0.26, strand)),
          i ? 0.19 : lerp(-0.67 - 0.45 * sweep, -0.58 + 0.27 * curl, strand),
        )
          .premultiply(neck.quaternion)
          .premultiply(spine.quaternion)
        hand.slerp(dest, gesture)
      }
      if (!i && reachPhone) {
        phoneAngle.set(
          PI / 2 + phoneRoll + 0.065 * life.settle,
          0.425 * liftPhone,
          0.08 + 0.404 * liftPhone - 0.07 * swipe,
        )
        hand.slerp(dest.setFromEuler(phoneAngle), reachPhone)
      }
      aim
        .add(temp.set(0, 0.076 * upperScale, 0).applyQuaternion(hand))
        .sub(root.position)
        .applyQuaternion(back)
        .multiplyScalar(1 / upperScale)
      hand.premultiply(back)
      pole.set(0.56, -0.86, side * 0.25)
      pole.lerp(temp.set(0.16, -1, side * 0.1), sit)
      if (gesture) pole.lerp(i ? temp.set(-0.61, -1, -0.13) : temp.set(-0.23, -1, 0.68), gesture)
      if (i && palmUp) pole.lerp(temp.set(0.32, -1, -0.22), palmUp)
      if (!i && reachPhone) pole.lerp(temp.set(0.34, -1, 0.42), reachPhone)
      solve(shoulder, elbow, wrist, aim, pole, hand)
      grip[i] = Math.max(
        carrying * 0.94,
        (handle + rearGrip) * 0.72,
        (0.18 -
          0.126 * gesture +
          0.028 * life.settle +
          (i ? 0.17 * cheek - 0.11 * palmUp : 0.4 * curl)) *
          sit,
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
      // The hanging shell swings outward under her wrist as she pushes
      // the door so its rim clears the lower trim.
      const pushSwing = leaving && !i ? band(8.32, 8.62, 9.03, 9.44) : 0
      helmet.rotation.set(
        0.096 * swing * (1 - liftBag) + 0.67 * pushSwing,
        yaw * (1 - liftBag),
        ((0.16 * hang) / 0.094) * (1 - liftBag) + 0.43 * pushSwing,
        'YXZ',
      )
      if (deposit === 1) helmet.position.copy(rearSeat[i])
      else helmet.position.copy(palm).sub(temp.set(0, 0.23, 0).applyQuaternion(helmet.quaternion))
    }
    grip[0] *= 1 - holding
    left.hand.morphTargetInfluences[1] = holding
    left.hand.morphTargetInfluences[2] = swipe * holding
    updateCloth(seated, stride, time, grip, belt)
  }
  return { group, root, face, helmets, left, right, palms, pose }
}
