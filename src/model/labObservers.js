import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeWalker } from './walker.js'
import { makePassengerBody } from './passengerBody.js'
import { makePassengerHead } from './passengerHead.js'

const { sin, PI } = Math
const { smoothstep, lerp } = T.MathUtils
const pulse = (t, a, b, c, d) => smoothstep(t, a, b) * (1 - smoothstep(t, c, d))

// These spectators keep their feet planted. Batch both legs and the original
// shoes in hip space. Restore winding where the rig mirrors a limb.
function planted({ root, left, right }) {
  root.updateMatrixWorld(true)
  const local = root.matrixWorld.clone().invert()
  const pieces = [],
    sources = new Set()
  let material
  for (const [s, limb] of [
    [1, left],
    [-1, right],
  ]) {
    limb.ankle.rotation.y = s * 0.12
    limb.hip.updateMatrixWorld(true)
    limb.hip.traverse((part) => {
      if (!part.isMesh) return
      material = part.material
      const g = part.geometry.clone().applyMatrix4(part.matrixWorld).applyMatrix4(local)
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i))
      if (part.matrixWorld.determinant() < 0) {
        const a = g.index.array
        for (let i = 0; i < a.length; i += 3) {
          const swap = a[i]
          a[i] = a[i + 1]
          a[i + 1] = swap
        }
      }
      sources.add(part.geometry)
      pieces.push(g)
    })
    limb.hip.removeFromParent()
  }
  const legs = new T.Mesh(mergeGeometries(pieces), material)
  legs.name = 'Planted legs'
  root.add(legs)
  for (const g of [...sources, ...pieces]) g.dispose()
}

function contact() {
  const g = new T.CircleGeometry(1, 24)
  const a = new Float32Array(g.attributes.position.count)
  a[0] = 0.54
  g.setAttribute(
    'color',
    new T.Float32BufferAttribute(Array.from(a, (v) => [0, 0, 0, v]).flat(), 4),
  )
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  )
  mesh.scale.set(0.37, 0.33, 1)
  mesh.rotation.x = -PI / 2
  return mesh
}

function spectator(companion, x, paired) {
  const rig = companion ? makePassengerBody(makePassengerHead()) : makeWalker()
  const { root, face, neck, spine, left, right } = rig
  planted(rig)
  if (companion) {
    root.updateMatrixWorld(true)
    face.userData.bindHair(neck, spine)
  } else root.position.y = 0.92
  root.position.x = x
  root.rotation.y = PI / 2
  const shadow = contact()
  shadow.position.set(0, 0.003 - root.position.y, 0)
  root.add(shadow)
  const phase = companion ? 1.82 : 0
  const toward = companion ? -1 : 1
  const limbs = [left, right]
  function update(time, impact, reduced, targetX, targetZ, height, response) {
    const t = impact - (companion ? 0.032 : 0)
    const breathe = reduced ? 0 : sin(time * 1.9 + phase)
    const flinch = reduced ? 0 : response * pulse(t, 0.068, 0.16, 0.189, 0.39)
    const surprise = reduced ? 0 : response * pulse(t, 0.098, 0.29, 0.46, 1.02)
    const glance = paired && !reduced ? pulse(t, 0.59, 0.96, 1.29, 1.83) : 0
    const dx = targetX - x
    const aim = Math.atan2(dx, targetZ)
    const yaw = lerp(aim, toward * 1.37, glance)
    const down = Math.atan2(height + (companion ? 1.49 : 1.66) - 0.95, Math.hypot(dx, targetZ))
    const pitch = lerp(down, 0.14 * toward, glance)
    const lean = 0.044 + 0.012 * breathe - 0.156 * flinch
    spine.rotation.set(0.014 * breathe, 0.315 * yaw, lean, 'YXZ')
    neck.rotation.set(
      -0.052 * toward * glance,
      0.685 * yaw,
      pitch - lean - 0.134 * flinch + 0.012 * breathe,
      'YXZ',
    )
    const blink =
      1 - smoothstep(Math.abs(((time + phase) % (companion ? 3.39 : 4.17)) - 1.42), 0.012, 0.108)
    face.userData.blink(reduced ? 0 : Math.max(blink, flinch * 0.92), 0.21 * yaw)
    face.userData.speak(0.09 * surprise, 0.5 * surprise, 0.1 * glance)
    face.userData.motion?.(0.09 * breathe - 0.3 * flinch, 0)
    for (let i = 0; i < 2; i++) {
      const limb = limbs[i],
        s = i ? -1 : 1
      const cover = companion ? (i === 0 ? surprise : 0) : i === 1 ? 0.8 * surprise : 0
      const lift = flinch * 0.34 + surprise * (i === 0 ? 0.38 : 0.57)
      limb.shoulder.rotation.set(
        -s * (0.14 + 0.092 * flinch),
        0,
        0.052 - 0.165 * lift - (companion ? 0.39 : 0.085) * cover,
        'YXZ',
      )
      limb.elbow.rotation.set(
        -s * (0.083 + 0.34 * cover),
        0,
        lerp(-0.31 - 0.016 * breathe - 1.27 * lift, -2.57, cover),
        'YXZ',
      )
      limb.wrist.rotation.set(-s * 0.08, s * (1.26 - 0.51 * lift), 0.1 + 0.15 * cover, 'YXZ')
    }
    if (companion) rig.updateCloth(0, 0, time)
  }
  return { root, update }
}

export function makeLabObservers(withCompanion) {
  const root = new T.Group()
  root.name = 'Observation deck'
  const people = [spectator(false, withCompanion ? -0.47 : 0, withCompanion)]
  if (withCompanion) people.push(spectator(true, 0.47, true))
  for (const person of people) root.add(person.root)
  root.traverse((obj) => obj.layers.set(1))
  let lastTime, lastImpact, lastReduced, lastX, lastZ
  function update(test, reduced = false) {
    const time = test.observerTime ?? test.elapsed ?? 0
    const impact = test.impactTime
    const side = test.side || 0
    // Undo the impact hall transform. On a lateral run the moving car
    // approaches the stationary target down the same local X rail.
    const track = side ? 11.65 - test.shift : test.x
    const follow = side ? 1 - smoothstep(impact, -0.12, 0.29) : 0
    const x = track + (side ? side * test.strikerZ * follow : 0) - root.position.x
    const z = side * (test.hitX ?? 0) * (1 - follow) - root.position.z
    if (
      time === lastTime &&
      impact === lastImpact &&
      reduced === lastReduced &&
      x === lastX &&
      z === lastZ
    )
      return
    const response = 0.1 + 0.9 * smoothstep(test.mph ?? 50, 5, 50)
    for (const person of people)
      person.update(time, impact, reduced, x, z, root.position.y, response)
    lastTime = time
    lastImpact = impact
    lastReduced = reduced
    lastX = x
    lastZ = z
  }
  function dispose() {
    const unique = new Set()
    root.traverse((o) => {
      if (!o.isMesh) return
      unique.add(o.geometry)
      unique.add(o.material)
      if (o.skeleton) unique.add(o.skeleton)
      // The yarn swatch is shared with the live cabin driver.
      if (o.material.map && o.material.name !== 'Heather gray fleece') unique.add(o.material.map)
    })
    root.removeFromParent()
    for (const item of unique) item.dispose()
  }
  return { root, update, dispose }
}
