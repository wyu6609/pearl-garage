import * as T from 'three'
import { hub, axis } from '../../model/steering.js'
import { V, steel, bright, cast, rubber, copper, brass } from './parts.js'

// Cardan coupling as in PearlMotion.cpp. The second journal stays normal to
// both the driven shaft and the first journal, even at an oblique angle.
function coupling(parts, parent, center, from, to, input, output) {
  const a = from.clone().cross(to).normalize(),
    b = to.clone().cross(a)
  const cross = parts(parent, 'Universal joint', center)
  const point = (dir, d, journal, j) =>
    V(center).addScaledVector(dir, d).addScaledVector(journal, j).toArray()
  for (const [fork, dir, sign, journal] of [
    [input, from, 1, a],
    [output, to, -1, b],
  ]) {
    cross.rod(brass, point(dir, 0, journal, -20), point(dir, 0, journal, 20), 6)
    fork.rod(steel, point(dir, 23 * sign, journal, 0), point(dir, 36 * sign, journal, 0), 20, 20, 14)
    for (const s of [-1, 1]) {
      fork.rod(steel, point(dir, 0, journal, s * 19), point(dir, 26 * sign, journal, s * 14), 8)
      fork.rod(bright, point(dir, 0, journal, s * 15), point(dir, 0, journal, s * 24), 10)
    }
  }
  const joint = cross.finish()
  const first = new T.Vector3(),
    second = new T.Vector3(),
    before = new T.Vector3()
  const twist = new T.Vector3(),
    q = new T.Quaternion()
  return (angle) => {
    q.setFromAxisAngle(from, angle)
    first.copy(a).applyQuaternion(q)
    const phase = Math.atan2(first.dot(b), first.dot(a))
    before.copy(b).applyQuaternion(q)
    second.copy(b).applyAxisAngle(to, phase)
    joint.quaternion
      .setFromAxisAngle(
        first,
        Math.atan2(first.dot(twist.crossVectors(before, second)), before.dot(second)),
      )
      .multiply(q)
    return phase
  }
}

export function steering(parent, parts) {
  const center = hub.clone().multiplyScalar(1000)
  const top = center.clone().addScaledVector(axis, -306)
  const bottom = V([-1101, 544, 358]),
    pinion = V([-1179, 365, 339])
  const middleAxis = top.clone().sub(bottom).normalize(),
    lowerAxis = bottom.clone().sub(pinion).normalize()
  const wheel = parts(parent, 'Handwheel', center.toArray())
  const intermediate = parts(parent, 'Intermediate shaft', top.toArray())
  const gear = parts(parent, 'Pinion', pinion.toArray())
  const first = coupling(parts, parent, top.toArray(), axis, middleAxis, wheel, intermediate)
  const second = coupling(parts, parent, bottom.toArray(), middleAxis, lowerAxis, intermediate, gear)
  const face = new T.Quaternion().setFromUnitVectors(V([0, 0, 1]), axis)
  const rimPoint = (x, y, z) => V([x, y, z]).applyQuaternion(face).add(center).toArray()
  const at = (d) => center.clone().addScaledVector(axis, -d).toArray()
  if (!wheel.ready) {
    wheel.add(rubber, new T.TorusGeometry(174, 18, 14, 72).applyQuaternion(face).translate(...at(0)))
    wheel.add(steel, new T.TorusGeometry(157, 2.5, 8, 72).applyQuaternion(face).translate(...at(5)))
  }
  wheel.rod(cast, at(38), at(-20), 70, 36, 62)
  wheel.rod(bright, at(-20), at(-24), 24, 28)
  wheel.rod(rubber, at(-24), at(-25), 20, 28)
  for (const s of [-1, 1]) {
    wheel.rod(cast, rimPoint(s * 55, 0, 0), rimPoint(s * 163, -5, 0), 39, 18, 23)
    wheel.rod(steel, rimPoint(s * 44, -42, 0), rimPoint(s * 24, -167, 0), 14)
    wheel.rod(bright, rimPoint(s * 111, 2, 28), rimPoint(s * 111, 2, 34), 20)
    wheel.rod(rubber, rimPoint(s * 111, 2, 34), rimPoint(s * 111, 2, 36), 16)
  }
  wheel.rod(bright, at(24), at(280), 13)
  for (const d of [55, 92, 227]) wheel.rod(cast, at(d), at(d + 22), 23, 12)
  intermediate.rod(
    bright,
    top.clone().addScaledVector(middleAxis, -25).toArray(),
    bottom.clone().addScaledVector(middleAxis, 25).toArray(),
    12,
  )
  intermediate.rod(
    steel,
    top.clone().addScaledVector(middleAxis, -196).toArray(),
    bottom.clone().addScaledVector(middleAxis, 31).toArray(),
    16,
    10,
  )
  gear.rod(
    bright,
    bottom.clone().addScaledVector(lowerAxis, -26).toArray(),
    pinion.clone().addScaledVector(lowerAxis, -19).toArray(),
    11,
  )
  if (!gear.ready) {
    const toothAxis = new T.Quaternion().setFromUnitVectors(V([0, 1, 0]), lowerAxis)
    for (let i = 0; i < 12; i++)
      gear.add(
        brass,
        new T.BoxGeometry(4, 22, 3)
          .translate(11, 0, 0)
          .rotateY((i * Math.PI) / 6)
          .applyQuaternion(toothAxis)
          .translate(...pinion.toArray()),
      )
  }
  wheel.finish(0.25)
  intermediate.finish(0.7)
  gear.finish(0.61)
  const rack = parts(parent, 'Sliding rack')
  const housing = parts(parent, 'Steering gear')
  const assist = parts(parent, 'Assist motor', [-1096, 425, 0])
  rack.rod(bright, [-1160, 365, -553], [-1160, 365, 553], 10)
  for (let i = 0; i < 26; i++) rack.box(brass, [-1170, 365, 247 + i * 5.4], [4, 13, 2.8])
  // Leave the assist motor open so the rotor and windings are visible.
  assist.rod(steel, [-1096, 425, -295], [-1096, 425, -84], 25)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      x = Math.cos(a),
      y = Math.sin(a)
    assist.rod(bright, [-1096 + 24 * x, 425 + 24 * y, -265], [-1096 + 24 * x, 425 + 24 * y, -98], 4)
    housing.rod(copper, [-1096 + 39 * x, 425 + 39 * y, -265], [-1096 + 39 * x, 425 + 39 * y, -98], 6)
  }
  for (const z of [-273, -97]) housing.rod(steel, [-1096, 425, z], [-1096, 425, z + 8], 49)
  housing.rod(cast, [-1096, 425, -291], [-1160, 365, -291], 29)
  assist.finish()
  const links = [-1, 1].map((s) => {
    const boot = parts(parent, 'Steering boot', [-1160, 365, 336 * s])
    const arm = parts(parent, 'Steering knuckle', [-1345, 364, 685 * s])
    const end = parts(parent, 'Tie rod', [-1203, 362, 648 * s])
    const point = (d) => [-1160, 365, s * d]
    housing.rod(steel, point(309), point(336), 34)
    for (let i = 0; i < 10; i++)
      boot.rod(rubber, point(336 + i * 11), point(347 + i * 11), 36 - i * 1.5, 24, 24 - i * 1.3)
    rack.rod(brass, point(521), point(532), 16, 6)
    end.tube(steel, [point(542), point(570), [-1173, 349, 610 * s], [-1203, 325, 648 * s]], 14)
    end.rod(bright, [-1203, 304, 648 * s], [-1203, 387, 648 * s], 12)
    arm.rod(cast, [-1345, 364, 685 * s], [-1203, 362, 648 * s], 21)
    arm.rod(steel, [-1345, 364, 641 * s], [-1345, 364, 804 * s], 48)
    arm.rod(bright, [-1345, 364, 804 * s], [-1345, 364, 823 * s], 78)
    for (let i = 0; i < 5; i++) {
      const x = -1345 + 57 * Math.cos((i * 2 * Math.PI) / 5),
        y = 364 + 57 * Math.sin((i * 2 * Math.PI) / 5)
      arm.rod(steel, [x, y, 823 * s], [x, y, 874 * s], 6)
    }
    boot.finish(0.07, 0.57)
    end.finish()
    arm.finish()
    const radial = end.node.position.clone().sub(arm.node.position)
    const rest = V(point(542)).sub(end.node.position).normalize()
    const link = new T.Vector3()
    return (yaw, travel, all) => {
      // The complete chassis already supplies the wheel hubs.
      arm.node.visible = !all
      boot.node.scale.z = 1 + (s * travel) / 110
      arm.node.rotation.y = yaw
      end.node.position.copy(radial).applyQuaternion(arm.node.quaternion).add(arm.node.position)
      link
        .set(-1160, 365, 542 * s + travel)
        .sub(end.node.position)
        .normalize()
      end.node.quaternion.setFromUnitVectors(rest, link)
    }
  })
  housing.finish()
  rack.finish()
  return (t, all) => {
    const angle = 1.22 * Math.sin(t * 1.9)
    wheel.node.quaternion.setFromAxisAngle(axis, angle)
    const middle = first(angle)
    intermediate.node.quaternion.setFromAxisAngle(middleAxis, middle)
    gear.node.quaternion.setFromAxisAngle(lowerAxis, second(middle))
    assist.node.rotation.z = 12 * angle
    const yaw = angle / 14.3
    rack.node.position.z = -142 * Math.sin(yaw)
    for (const link of links) link(yaw, rack.node.position.z, all)
  }
}
