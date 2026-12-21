import * as T from 'three'
import {
  arm,
  casting,
  chestForm,
  headForm,
  lowerBody,
  restraintMotion,
  shoulderWebbing,
} from './crashDummy.js'
import { hub } from './steering.js'

const { smoothstep, clamp } = T.MathUtils
const hip = new T.Vector3(-0.134, 0.748, hub.z)

// All three restraints run from the outboard pillar to the inboard buckle.
// Mirror the whole articulated rig, including the pelvic belt and targets.
export function makeTestOccupants() {
  const root = new T.Group()
  root.name = 'Belted test passengers'
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.61 })
  const skull = headForm(material)
  const chest = chestForm(material)
  const legs = lowerBody(material)
  const coupling = casting('ATD neck', material, ({ drum }) => {
    drum(0x24252a, [0, 0.042, 0], 0.043, 0.092)
    for (let i = 0; i < 5; i++)
      drum(i % 2 ? 0xadb4b8 : 0x45494e, [0, i * 0.017 + 0.009, 0], 0.047, 0.009)
  })
  // Share one set of castings and arm solvers. Each seat needs only its
  // own transforms and a webbing mesh that follows its moving shoulder.
  const arms = new T.Group()
  const solve = [arm(1, material, arms), arm(-1, material, arms)]
  const pivot = new T.Vector3()
  function seat(name, row, sign) {
    const mount = new T.Group()
    mount.name = name
    const rear = row === 2
    const scale = rear ? 0.936 : 1
    const width = rear ? 0.87 : 0.93
    const center = rear ? 0.406 : hub.z
    mount.scale.set(scale, scale, sign * width)
    mount.position.set(rear ? 0.966 : 0, rear ? 0.098 : 0, sign * (center - width * hub.z))
    const head = skull.clone(),
      neck = coupling.clone(),
      torso = chest.clone()
    const belt = shoulderWebbing()
    const limbs = arms.children.map((m) => m.clone())
    mount.add(legs.clone(), torso, neck, head, belt.mesh, ...limbs)
    root.add(mount)

    return (time, side, intrusion, mph, measureOnly) => {
      // Resolve the pulse in this passenger's local frame. The inboard
      // passenger can move further before the belt arrests the torso.
      const direction = side * sign
      const near = direction > 0
      const t = time - (rear ? 0.005 : 0)
      const motion = restraintMotion(mph, near)
      const pulse = (a, b, c) => motion * smoothstep(t, a, b) * (1 - smoothstep(t, b, c))
      const load = pulse(0.001, 0.082, 0.2)
      const recoil = pulse(0.146, 0.21, 0.34)
      const slump = smoothstep(t, 0.21, 0.46) * motion * smoothstep(motion, 0.25, 1)
      const pitch = (0.127 * load - 0.036 * recoil + 0.04 * slump) * (side ? 0.24 : rear ? 1.17 : 1)
      const lateral =
        direction * (pulse(0.003, 0.071, 0.171) - 0.4 * pulse(0.132, 0.205, 0.36) + 0.15 * slump)
      const roll = lateral * (near ? 0.11 - (rear ? 0 : 0.17 * intrusion) : 0.29)
      torso.rotation.set(roll, 0, pitch)
      torso.position.copy(hip).sub(pivot.copy(hip).applyQuaternion(torso.quaternion))
      torso.position.x -= (side ? 0.005 : 0.021) * load + 0.006 * slump
      torso.position.y -= 0.012 * load + 0.006 * slump
      if (near) torso.position.z -= (rear ? 0.028 : 0.039) * load
      torso.updateMatrix()
      if (!measureOnly) belt.update(torso)

      const nod =
        (pulse(0.016, 0.096, 0.201) - 0.34 * pulse(0.167, 0.232, 0.36)) * (side ? 0.21 : 1)
      const flex =
        direction * (pulse(0.009, 0.086, 0.196) - 0.41 * pulse(0.159, 0.221, 0.39) + 0.15 * slump)
      neck.position.set(-0.11, 1.221, hub.z).applyMatrix4(torso.matrix)
      neck.rotation.set(roll + 0.25 * flex, 0, pitch + 0.184 * nod + 0.064 * slump)
      head.position.set(0, 0.067, 0).applyQuaternion(neck.quaternion).add(neck.position)
      head.position.x -= 0.026
      head.rotation.set(roll + 0.45 * flex, 0, pitch + 0.313 * nod + 0.13 * slump)

      if (measureOnly) return
      const lift = pulse(0.025, 0.1, 0.255) * (side ? 0.3 : 1)
      for (const place of solve)
        place(torso, 0, lift, slump, side, lateral * (near ? 0.018 : 0.095), true)
      for (let i = 0; i < limbs.length; i++) {
        limbs[i].position.copy(arms.children[i].position)
        limbs[i].quaternion.copy(arms.children[i].quaternion)
      }
    }
  }
  const poses = [
    seat('Front passenger', 1, -1),
    seat('Rear left passenger', 2, 1),
    seat('Rear right passenger', 2, -1),
  ]
  let lastTime, lastSide, lastIntrusion, lastMph
  function update(test, measureOnly = false) {
    const time = clamp(test.impactTime, 0, 0.47)
    const side = test.side || 0
    const intrusion = side ? clamp(test.intrusion || 0, 0, 0.32) : 0
    const mph = test.mph
    if (time === lastTime && side === lastSide && intrusion === lastIntrusion && mph === lastMph)
      return
    for (const pose of poses) pose(time, side, intrusion, mph, measureOnly)
    lastMph = mph
    lastTime = measureOnly ? undefined : time
    lastSide = side
    lastIntrusion = intrusion
  }
  update({ impactTime: -1 })
  function dispose() {
    const geometries = new Set(),
      materials = new Set()
    root.traverse((part) => {
      if (!part.isMesh) return
      geometries.add(part.geometry)
      materials.add(part.material)
    })
    for (const geometry of geometries) geometry.dispose()
    for (const mat of materials) mat.dispose()
    root.removeFromParent()
  }
  return { root, update, dispose }
}
