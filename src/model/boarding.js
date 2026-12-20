import * as T from 'three'
import { makeWalker } from './walker.js'
import { panels } from '../inspection.js'

const { PI, sin, cos } = Math
const mix = T.MathUtils.lerp,
  smooth = T.MathUtils.smoothstep
const down = new T.Vector3(0, -1, 0)
const up = new T.Vector3(0, 1, 0)
// Roll the forearm into a palm-out position. This keeps the wrist and
// elbow on the same interpolation arc as the hand passes vertical.
const palmOut = new T.Quaternion().setFromAxisAngle(up, 2.7)
const hinge = new T.Vector3(...panels.frontLeft.pivot)

// Each footprint stores the instant of heel strike, position and heading.
// Leave the heel fixed during stance, then roll onto the toe and swing.
const steps = [
  [
    [-0.18, 3.52, 1.5, 0],
    [0.58, 2.17, 1.5, 0],
    [1.34, 0.823, 1.48, 0.54],
    [1.93, 0.602, 1.49, 1.37],
    [3.73, 0.38, 1.43, -0.26],
    [4.14, 0.001, 1.245, -0.45],
  ],
  [
    [-0.56, 4.17, 1.3, 0],
    [0.2, 2.85, 1.3, 0],
    [0.96, 1.495, 1.3, 0],
    [1.72, 0.366, 1.31, 1.05],
    [3.24, 0.29, 1.2, -0.65],
  ],
]

// After the story the scene clock counts down. Plant the outside foot,
// pivot and take new forward strides instead of reversing the approach.
const farewell = 2.16
const away = [
  [
    [0, 0.602, 1.49, 1.37],
    [0.44, 0.87, 1.338, 2.71],
    [1.2, 2.398, 1.3, PI],
    [1.96, 3.9, 1.3, PI],
  ],
  [
    [0, 0.366, 1.31, 1.05],
    [0.82, 1.652, 1.5, PI],
    [1.58, 3.15, 1.5, PI],
    [2.34, 4.65, 1.5, PI],
  ],
]

function footprint(t, track, target) {
  let i = 0
  while (i + 1 < track.length && t >= track[i + 1][0]) i++
  const [at, x, z, yaw] = track[i]
  const [end, dx, dz, angle] = track[i + 1] || track[i]
  const stride = Math.min(1, Math.hypot(dx - x, dz - z) * 1.7)
  const lift = Math.min(0.38, (end - at) * 0.65, 0.17 + 0.21 * stride)
  const swing = lift ? T.MathUtils.clamp((t - end + lift) / lift, 0, 1) : 0
  const s = smooth(swing, 0, 1),
    arc = stride * sin(swing * PI)
  const tilt = 0.31 * arc * (1 - swing * 1.5)
  target.set(mix(x, dx, s), 0.083 + 0.116 * arc, mix(z, dz, s))
  return [mix(yaw, angle, s), tilt]
}

// A long farewell has room for quiet stretches. Time the broad gestures to
// the whole reading and the smaller accents to individual spoken phrases.
// Use only the voice clock so pauses and dropped frames never shift the pose.
function reflection({ time, duration, split, beat, index = 0 }) {
  const hold = (start, end, rise = 0.66, fall = 0.81) =>
    smooth(time, start, start + rise) * (1 - smooth(time, end - fall, end))
  const active = hold(0, duration, 0.44, 0.68)
  const phrase = beat ?? time
  const accent = 1 - smooth(Math.abs(phrase - 0.36), 0.04, 0.34)
  const stress = accent * (0.55 + 0.45 * cos(2.4 * index))
  const question = hold(0.35, duration * 0.113)
  const answer = hold(duration * 0.195, duration * 0.283)
  const both = hold(duration * 0.39, duration * 0.46, 0.83, 0.62)
  const aside = hold(duration * 0.568, duration * 0.657)
  const thought = hold(duration * 0.77, duration * 0.82)
  const last = hold(split - 0.25, duration - 0.38)

  const lookAway = hold(duration * 0.135, duration * 0.186, 0.47, 0.52)
  const lookDown = hold(duration * 0.684, duration * 0.75, 0.61, 0.66)
  const shift = hold(4, duration * 0.4, 2, 1.7) - hold(duration * 0.55, duration * 0.83, 1.6, 2)
  const breath = sin(1.47 * time + 0.42 * sin(time * 0.57))
  // Stagger short blinks independently of the sentence rhythm.
  const blinkTime = time + 0.55 * sin(0.82 * time) + 0.28 * sin(0.37 * time)
  const blink = 1 - smooth(Math.abs((blinkTime % 3.68) - 1.72), 0.005, 0.074)
  return {
    active,
    blink: active * blink,
    tilt: active * (0.041 * shift + 0.006 * breath),
    turn: active * (0.054 * (answer - question) - 0.072 * lookAway),
    lean: active * (0.01 * breath + 0.03 * last + 0.014 * stress),
    glance: active * (0.22 * lookDown - 0.36 * lookAway + 0.018 * sin(1.16 * time)),
    nod: active * (0.124 * lookDown - 0.045 * lookAway + 0.072 * stress - 0.029 * both),
    headTilt: active * (0.046 * question - 0.058 * answer + 0.039 * thought),
    right: active * Math.min(1, 0.96 * question + 0.89 * both + aside + 0.91 * last),
    left: active * Math.min(1, answer + 0.83 * both + 0.9 * thought),
    // Open both hands to the sides, or bring one in towards the chest.
    spread: 0.13 * both,
    inward: [0.31 * thought, 0.43 * aside],
    accent: 0.46 * stress + 0.14 * breath + 0.22 * last,
  }
}

export function makeBoarding() {
  const { root, spine, neck, face, left, right } = makeWalker()
  // Both hands share the same mirrored mesh. Fold the fingers over the
  // leather rim as the walking rig settles into the seated driver's grip.
  const hand = left.wrist.children[0].geometry
  const curl = hand.attributes.position.clone()
  for (let i = 0; i < curl.count; i++) {
    const length = -curl.getY(i) - 0.091
    if (length <= 0) continue
    const angle = length / 0.031
    curl.setX(i, curl.getX(i) + 0.029 * (1 - cos(angle)))
    curl.setY(i, -0.091 - 0.042 * sin(angle))
  }
  hand.morphAttributes.position = [curl]
  for (const arm of [left, right]) arm.wrist.children[0].updateMorphTargets()
  const feet = [new T.Vector3(), new T.Vector3()]
  const dir = new T.Vector3(),
    bend = new T.Vector3(),
    upper = new T.Vector3(),
    lower = new T.Vector3()
  const a = new T.Quaternion(),
    b = new T.Quaternion(),
    c = new T.Quaternion()
  const inv = new T.Quaternion(),
    aim = new T.Vector3()
  // Orient the segments by their absolute directions in hip or spine space.
  function solve(start, end, tip, length1, length2, first, second, third, weight = 1) {
    dir.subVectors(end, start.position)
    const len = T.MathUtils.clamp(
      dir.length(),
      Math.abs(length1 - length2) + 0.001,
      length1 + length2 - 0.00001,
    )
    dir.normalize()
    bend.copy(tip).addScaledVector(dir, -tip.dot(dir)).normalize()
    const along = (len * len + length1 ** 2 - length2 ** 2) / (2 * len)
    upper
      .copy(dir)
      .multiplyScalar(along)
      .addScaledVector(bend, Math.sqrt(Math.max(0, length1 ** 2 - along ** 2)))
    lower.copy(dir).multiplyScalar(len).sub(upper).normalize()
    a.setFromUnitVectors(down, upper.normalize())
    b.setFromUnitVectors(down, lower)
    first.quaternion.slerp(a, weight)
    second.quaternion.slerp(a.invert().multiply(b), weight)
    third.quaternion.slerp(b.invert().multiply(c), weight)
  }
  const pole = new T.Vector3()
  const contact = new T.Vector3()
  const torsoInv = new T.Quaternion()
  const palm = new T.Quaternion()
  const handPose = new T.Euler()
  function pose(t, open, speech, exit = false) {
    const S = (start, end) => smooth(t, start, end)
    const band = (a, b, c, d) => S(a, b) * (1 - S(c, d))
    const leaving = exit && t < farewell
    const elapsed = farewell - t
    const walk = leaving ? 1 - S(1.36, 1.92) : 1 - S(1.24, 1.83)
    // During speech the scene clock stops, but the voice clock continues.
    // The driver waves on arrival only. On exit, let his hands settle
    // before the turn and let the walking gait take over.
    const voice = speech?.time ?? 0
    const story = exit && speech ? reflection(speech) : null
    const progress = Math.min(1, voice / Math.max(0.01, speech?.duration ?? 1))
    const animation = smooth(voice, 0, 0.24) * (1 - S(2.16, 2.76))
    const talk = smooth(voice, 0.09, 0.6)
    const gesture = exit ? 0 : talk * (1 - S(2.16, 2.8))
    const wave = exit ? 0 : band(1.7, 2.065, 2.72, 2.97) * (1 - talk)
    const beat = sin((t - 2 + voice) * PI * 4.7)
    const punch = speech ? 1 - smooth(Math.abs(voice - speech.split - 0.21), 0, 0.42) : 0
    const emphasis = 0.46 * sin(voice * 3.9) + 0.65 * punch
    const pull = band(2.92, 3.24, 3.55, 3.83)
    const grip = exit ? 0 : band(2.91, 3.235, 3.63, 3.87)
    const guide = band(exit ? 2.91 : 3.31, exit ? 3.23 : 3.545, 4.0, 4.29)
    const closing = exit ? band(2.88, 3.24, 3.29, 3.61) : 0
    const follow = band(3.53, 3.86, 4.03, 4.31)
    const enter = S(3.77, 4.51),
      sit = S(4.3, 4.955),
      settle = S(4.69, 5.14)
    const duck = band(3.88, 4.43, 4.53, 4.98)
    const phase = ((t - 0.2) * PI) / 0.38
    const sway = 0.024 * sin(phase) * walk
    const yaw = leaving
      ? mix(1.45, PI, smooth(elapsed, 0.13, 0.85))
      : 1.45 * band(1.21, 1.91, 2.61, 3.225) - 0.555 * band(3.41, 4.08, 4.36, 4.92)
    root.rotation.y = yaw
    const travel = t < 1.52 ? t : 1.52 + 0.2 * (1 - (1 - Math.min(1, (t - 1.52) / 0.4)) ** 2)
    const strideTime = Math.max(0, elapsed - 0.19)
    const x = leaving
      ? 0.48 + 1.975 * (strideTime < 0.45 ? strideTime ** 2 / 0.9 : strideTime - 0.225)
      : 3.55 -
        (3.07 * travel) / 1.72 -
        0.118 * S(2.7, 3.26) -
        0.29 * S(3.58, 4.16) -
        0.238 * S(4.27, 4.78) -
        0.108 * follow
    const z =
      1.4 +
      sway -
      0.106 * S(2.7, 3.24) -
      0.076 * S(3.58, 4.16) -
      0.824 * S(4.13, 4.96) +
      0.148 * band(3.25, 3.57, 3.72, 4.16) -
      0.037 * closing
    let height =
      0.914 -
      0.018 * walk -
      0.034 * walk * cos(2 * phase) -
      0.037 * pull -
      0.061 * enter -
      0.218 * sit -
      0.061 * duck -
      0.185 * band(3.98, 4.35, 4.43, 4.79)
    const footAngles = feet.map((f, i) =>
      leaving ? footprint(elapsed, away[i], f) : footprint(t, steps[i], f),
    )
    // Swing the trailing shoe around the planted foot on the pivot step.
    if (leaving) feet[1].z += 0.116 * band(1.34, 1.52, 1.59, 1.72)
    for (const [i, f] of feet.entries()) {
      const lift = i ? S(4.1, 4.65) : S(4.46, 5.12)
      const arc = sin(PI * lift)
      f.x = mix(f.x, i ? -0.575 : -0.565, lift) - 0.117 * arc
      f.z = mix(f.z, i ? 0.295 : 0.505, lift)
      f.y += 0.448 * lift + 0.232 * arc
      footAngles[i][0] *= 1 - lift
      footAngles[i][1] -= 0.235 * lift + 0.21 * arc
      // Match the two heel pivots and pedal angles from the footwell.
      f.lerp(aim.set(i ? -0.56135 : -0.56203, 0.5363, i ? 0.266 : 0.596), settle)
      footAngles[i][1] = mix(footAngles[i][1], i ? -0.803 : -0.7956, settle)
      const hip = i ? right.hip : left.hip
      const dx = f.x - x - sin(yaw) * hip.position.z,
        dz = f.z - z - cos(yaw) * hip.position.z
      height = Math.min(height, f.y + Math.sqrt(Math.max(0.25, 0.836 ** 2 - dx ** 2 - dz ** 2)))
    }
    root.position.set(x, height, z)
    const nod = band(2.045, 2.205, 2.215, 2.435) * (1 - (story?.active ?? animation))
    const turn = leaving ? band(1.26, 1.61, 1.79, 2.15) : 0
    const twist = (leaving ? -1 : 1) * cos(phase) * walk
    spine.rotation.set(
      -duck * 0.19 - 0.105 * closing + (story?.tilt ?? animation * 0.029 * sin(voice * 3.7)),
      0.066 * twist -
        0.36 * closing +
        0.16 * wave +
        0.14 * turn +
        (story?.turn ?? gesture * 0.085 * sin(voice * 2.9)),
      0.074 * walk +
        0.084 * pull +
        0.48 * duck -
        0.075 * settle +
        (story?.lean ?? animation * (0.027 + emphasis * 0.032)),
      'YXZ',
    )
    neck.rotation.set(
      0.07 * wave + (story?.headTilt ?? animation * 0.084 * sin(voice * 4.1)),
      (leaving ? 0.48 * turn : 0.61 * band(0.97, 1.38, 1.39, 1.92)) -
        0.2 * wave -
        0.56 * band(2.68, 3.15, 3.43, 3.94) +
        (story?.glance ?? -animation * 0.075 * sin(voice * 2.9)),
      0.12 * nod +
        0.23 * pull +
        0.08 * duck +
        (story?.nod ?? animation * (0.083 * emphasis + 0.017 * sin(6.8 * voice))),
      'YXZ',
    )
    const blink = 1 - smooth(Math.abs((voice % 2.82) - 1.48), 0.01, 0.079)
    face.userData.blink(
      band(1.37, 1.43, 1.44, 1.5) +
        band(3.68, 3.74, 3.76, 3.83) +
        (story?.blink ?? animation * blink),
    )
    if (speech) {
      const mouth = progress < 1 ? speech.mouth : 0
      const round = 0.36 + 0.29 * sin(voice * 17.5)
      face.userData.speak(mouth * (1 - round), mouth * round)
    } else if (exit) face.userData.speak(0, 0)
    else face.userData.speak(band(2.04, 2.1, 2.18, 2.25), band(2.25, 2.33, 2.55, 2.67))
    // Solve the contact in the swinging panel's frame, then move it to
    // the shoulder frame. The wrist stays a palm-length behind the target.
    const angle = panels.frontLeft.angle * open
    inv.copy(root.quaternion).invert()
    torsoInv.copy(spine.quaternion).invert().multiply(inv)
    for (const [i, limb] of [left, right].entries()) {
      const { hip, knee, ankle, shoulder, elbow, wrist } = limb
      const s = i ? -1 : 1
      shoulder.position.set(0.0217 * settle, 0.504 + 0.0211 * settle, s * (0.194 - 0.014 * settle))
      elbow.position.y = -0.315 + 0.028 * settle
      wrist.position.y = -0.265 + 0.005 * settle
      shoulder.children[1].scale.y = -elbow.position.y / 0.315
      elbow.children[1].scale.y = -wrist.position.y / 0.265
      aim.copy(feet[i]).sub(root.position).applyQuaternion(inv)
      c.setFromEuler(new T.Euler(0, footAngles[i][0] - yaw, footAngles[i][1], 'YXZ'))
      // Follow the foot in the sagittal plane as the knee rises above the sill.
      // A stationary forward pole would flip when the shin reaches hip height.
      pole.set(aim.y - hip.position.y, hip.position.x - aim.x, 0.04 * s)
      const tuck = S(i ? 4.18 : 4.56, i ? 4.66 : 5.07)
      // Ease the trouser legs into the more compact seated rig.
      pole.lerp(dir.set(-0.324, 0.116, 0.023 * s), settle)
      knee.position.y = mix(-0.425 + 0.06 * tuck, -0.345, settle)
      ankle.position.y = mix(-0.412 + 0.107 * tuck, i ? -0.227 : -0.243, settle)
      hip.children[1].scale.y = -knee.position.y / 0.425
      knee.children[1].scale.y = -ankle.position.y / 0.412
      solve(hip, aim, pole, -knee.position.y, -ankle.position.y, hip, knee, ankle)
      const hello = i ? wave : 0
      const swing = -s * 0.365 * twist
      const lift = story
        ? i
          ? story.right
          : story.left
        : gesture * (i ? 1 : 0.39 + 0.38 * sin(voice * 2.82 + 1.17))
      const accent = story?.accent ?? (i ? emphasis : cos(voice * 4.45))
      const inward = story ? story.inward[i] * lift : 0
      // Let the fingers relax at the sides, then open the palm as it rises.
      const rest = story ? story.active * (1 - lift) : 0
      wrist.children[0].morphTargetInfluences[0] = settle + 0.32 * rest + 0.4 * inward
      shoulder.rotation.set(
        -s * (0.067 + 0.12 * walk + lift * (0.265 - 0.094 * accent) + 0.048 * rest),
        story ? s * (story.spread * lift - inward) : 0,
        swing + 0.1 - lift * (0.23 + 0.16 * accent),
      )
      elbow.rotation.set(0, 0, -0.255 - 0.14 * walk - lift * (1.19 + 0.29 * accent) - 0.105 * rest)
      wrist.rotation.set(
        0,
        s * (1.25 + lift * (1.37 + 0.31 * accent) - 1.7 * inward),
        -0.16 * lift * accent,
      )
      if (hello) {
        a.setFromUnitVectors(down, dir.set(-0.47, 0.075, -0.875).normalize())
        b.setFromUnitVectors(down, dir.set(-0.315, 0.97, 0.205 + 0.21 * beat).normalize()).multiply(
          palmOut,
        )
        c.setFromEuler(new T.Euler(0.15 + 0.48 * beat, 0.05, -PI + 0.12, 'XYZ'))
        shoulder.quaternion.slerp(a, hello)
        elbow.quaternion.slerp(a.invert().multiply(b), hello)
        wrist.quaternion.slerp(b.invert().multiply(c), hello)
      }
      const wheel = i ? S(3.87, 4.55) : S(4.3, 5.04)
      const reach = i ? grip : guide
      if (reach) {
        const roll = i ? 0 : smooth(open, 0.07, 0.51)
        if (i) {
          // The right hand draws the handle out, then releases it and
          // slides past the trailing corner while the left takes the load.
          const release = S(3.545, 3.67)
          contact.set(
            0.046 + 0.339 * release,
            1.048 - 0.067 * S(3.67, 3.77),
            0.929 + 0.05 * sin(PI * release) - 0.226 * S(3.608, 3.723),
          )
          pole.set(0.57, -1, 0.22 + 1.35 * band(3.25, 3.55, 3.61, 3.75))
        } else {
          // Roll the left palm around the back of the window frame.
          // On Park it pushes the panel flat right through the latch.
          const corner = (roll * PI) / 2
          contact.set(
            0.22 + 0.04 * sin(corner) + (exit ? 0 : 0.088 * (1 - S(3.445, 3.545))),
            1.211,
            0.828 +
              0.019 * cos(corner) -
              0.01 * sin(corner) +
              (exit ? 0.077 * (1 - S(3.132, 3.23)) : 0),
          )
          const elbowRoom = band(3.28, 3.5, 3.65, 3.92)
          pole
            .set(
              -0.04 + 0.84 * S(3.53, 3.805),
              -0.86 + 1.44 * elbowRoom,
              1.05 - 0.99 * S(3.76, 3.93),
            )
            .applyAxisAngle(up, angle)
            .applyQuaternion(torsoInv)
        }
        handPose.set(0, (s * PI) / 2, -PI / 2, 'ZXY')
        palm.setFromAxisAngle(up, angle + 1.233 * roll).multiply(c.setFromEuler(handPose))
        aim
          .copy(contact)
          .sub(hinge)
          .applyAxisAngle(up, angle)
          .add(hinge)
          .add(dir.set(0, 0.08, 0).applyQuaternion(palm))
          .sub(root.position)
          .applyQuaternion(torsoInv)
        c.copy(torsoInv).multiply(palm)
        solve(shoulder, aim, pole, 0.315, 0.265, shoulder, elbow, wrist, reach)
      } else if (wheel) {
        // The seated cuff targets in reclined torso coordinates at 10 and 2.
        aim.set(-0.32, 0.379, 0.164 * s).lerp(dir.set(-0.29546, 0.43654, 0.19196 * s), settle)
        c.setFromEuler(new T.Euler(0, s * 1.4, -1.44, 'ZXY'))
        palm.setFromEuler(handPose.set(-s * 0.4, 0, 0.38, 'ZXY'))
        palm.multiply(a.setFromEuler(handPose.set(0, (s * PI) / 2, -2.09, 'ZXY')))
        c.slerp(palm, settle)
        solve(
          shoulder,
          aim,
          pole.set(0.4 - 0.325 * settle, -1, s * (0.3 - 0.17 * settle)),
          -elbow.position.y,
          -wrist.position.y,
          shoulder,
          elbow,
          wrist,
          wheel,
        )
      }
    }
  }
  return { root, pose, left, right }
}
