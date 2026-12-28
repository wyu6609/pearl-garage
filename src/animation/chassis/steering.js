import * as T from 'three'
import { hub, axis } from '../../model/steering.js'
import { addHandwheel } from '../../model/handwheel.js'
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
  const grips = parts(wheel.node, 'Rim and controls')
  const trim = parts(wheel.node, 'Wheel brightwork')
  if (!grips.ready) {
    const colors = {
      leather: 0x1e2025, seam: 0x090a0d, black: 0x14161b, switch: 0x303239,
      silver: 0xc3c7cc, chrome: 0xf1f4f6, ink: 0xe9eef2, pad: 0x292c32,
    }
    addHandwheel((finish, geometry) => {
      const part = finish === 'silver' || finish === 'chrome' ? trim : grips
      part.add(colors[finish], geometry)
    })
  }
  grips.finish(.04, .62)
  trim.finish(.72, .24)
  const at = (d) => center.clone().addScaledVector(axis, -d).toArray()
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
  // Fixed column supports surround the rotating shaft. Keep an open cutaway
  // along the shaft so the collapsible section and universal joint remain visible.
  const column = parts(parent, 'Column housing')
  for (const d of [64, 199, 251]) {
    column.rod(cast, at(d), at(d + 12), 29, 32)
    column.rod(bright, at(d + 12), at(d + 16), 23, 32)
  }
  for (const z of [-1, 1]) {
    const a = V(at(72)).add(V([0, 0, z * 24]))
    const b = V(at(196)).add(V([0, 0, z * 24]))
    column.rod(cast, a.toArray(), b.toArray(), 5, 16)
    column.box(cast, V(at(72)).add(V([0, 0, z * 42])).toArray(), [54, 10, 42], 4)
    column.rod(bright, V(at(72)).add(V([0, -9, z * 45])).toArray(),
      V(at(72)).add(V([0, 10, z * 45])).toArray(), 6, 6)
  }
  column.finish(.44, .43)
  for (let d = 105; d < 190; d += 11) wheel.rod(steel, at(d), at(d + 5), 16, 24)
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
  // Rack casing, end glands and pinion bearing boss: leave the toothed
  // section exposed rather than hide the rack-and-pinion engagement.
  housing.rod(cast, [-1160, 365, -309], [-1160, 365, 199], 23, 32)
  housing.box(cast, [-1160, 344, 298], [31, 9, 206], 3)
  housing.box(cast, [-1192, 360, 381], [25, 51, 13], 4)
  housing.rod(cast, [-1192, 378, 381], [-1164, 398, 342], 12)
  for (const d of [49, 60, 135]) {
    housing.rod(steel, pinion.clone().addScaledVector(lowerAxis, d).toArray(),
      pinion.clone().addScaledVector(lowerAxis, d + 7).toArray(), 16, 24)
  }
  housing.rod(cast, pinion.clone().addScaledVector(lowerAxis, 18).toArray(),
    pinion.clone().addScaledVector(lowerAxis, 49).toArray(), 25, 32)
  for (const z of [-235, 183]) {
    housing.box(cast, [-1160, 340, z], [78, 15, 47], 5)
    for (const x of [-1186, -1134]) housing.rod(bright, [x, 337, z], [x, 352, z], 7, 6)
  }
  assist.finish()
  const links = [-1, 1].map((s) => {
    // Beyond the cutaway, the driver-side gland sits outboard of the pinion.
    const start = s > 0 ? 407 : 336
    const span = s > 0 ? 90 : 110
    const boot = parts(parent, 'Steering boot', [-1160, 365, start * s])
    const arm = parts(parent, 'Steering knuckle', [-1345, 364, 685 * s])
    const end = parts(parent, 'Tie rod', [-1203, 362, 648 * s])
    const point = (d) => [-1160, 365, s * d]
    housing.rod(steel, point(start - 27), point(start), 34)
    for (let i = 0; i < 10; i++) {
      const d = start + i * span / 10, crest = 36 - i * 1.5, valley = crest - 8
      boot.rod(rubber, point(d), point(d + 5), valley, 28, crest)
      boot.rod(rubber, point(d + 5), point(d + span / 10), crest, 28, valley)
    }
    boot.rod(bright, point(start), point(start + 4), 30, 32)
    boot.rod(bright, point(start + span - 4), point(start + span + 1), 16, 24)
    rack.rod(brass, point(521), point(532), 16, 6)
    end.tube(steel, [point(542), point(570), [-1173, 349, 610 * s], [-1203, 325, 648 * s]], 14)
    end.rod(bright, [-1203, 304, 648 * s], [-1203, 387, 648 * s], 12)
    end.rod(cast, [-1203, 318, 648 * s], [-1203, 341, 648 * s], 22, 28)
    end.rod(rubber, [-1203, 341, 648 * s], [-1203, 356, 648 * s], 20, 24, 11)
    end.rod(bright, [-1203, 373, 648 * s], [-1203, 386, 648 * s], 17, 6)
    rack.rod(steel, point(532), point(542), 13, 24)
    rack.rod(bright, point(538), point(546), 17, 24)
    arm.rod(cast, [-1345, 364, 685 * s], [-1203, 362, 648 * s], 21)
    // The inboard shaft stays fixed while the carrier steers around the outer CV.
    const axle = parts(parent, 'Front half-shaft', [-1345, 364, 685 * s])
    const hubPoint = d => [-1345, 364, d * s]
    axle.rod(bright, hubPoint(230), hubPoint(685), 16, 24)
    axle.rod(steel, hubPoint(205), hubPoint(289), 43, 32)
    axle.rod(cast, hubPoint(196), hubPoint(210), 50, 24)
    axle.rod(steel, hubPoint(647), hubPoint(685), 47, 32, 53)
    for (const [base, dir] of [[289,1],[647,-1]]) {
      const p = d => hubPoint(base + d * dir)
      for (let i = 0; i < 6; i++) {
        const d = 17 * i, r = 43 - 4 * i
        axle.rod(rubber, p(d), p(d + 8), r, 24, r + 7)
        axle.rod(rubber, p(d + 8), p(d + 17), r + 7, 24, r - 4)
      }
      axle.rod(bright, p(0), p(6), 48, 24)
      axle.rod(bright, p(101), p(109), 21, 24)
    }
    axle.finish(.35, .46)
    arm.rod(steel, hubPoint(685), hubPoint(804), 53, 32, 41)
    arm.rod(cast, hubPoint(707), hubPoint(769), 63, 36)
    arm.rod(bright, hubPoint(770), hubPoint(781), 55, 32)
    arm.rod(cast, hubPoint(737), [-1345, 269, 698 * s], 35, 24, 21)
    arm.rod(bright, [-1345, 251, 698 * s], [-1345, 280, 698 * s], 17, 6)
    arm.rod(steel, hubPoint(823), hubPoint(844), 37, 32)
    arm.rod(bright, hubPoint(844), hubPoint(858), 23, 6)
    arm.rod(steel, hubPoint(858), hubPoint(865), 14, 24)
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
    const rackEnd = V(point(542))
    const rest = rackEnd.clone().sub(end.node.position)
    const length = rest.length()
    rest.normalize()
    const outer = new T.Vector3(), inner = new T.Vector3(), vertical = V([0, 1, 0])
    const error = (yaw, travel) => {
      outer.copy(radial).applyAxisAngle(vertical, yaw).add(arm.node.position)
      return outer.distanceToSquared(inner.set(rackEnd.x, rackEnd.y, rackEnd.z + travel)) - length * length
    }
    const link = new T.Vector3()
    return (yaw, travel, all) => {
      // The complete chassis already supplies the wheel hubs.
      axle.node.visible = arm.node.visible = !all
      boot.node.scale.z = 1 + (s * travel) / span
      // Solve each knuckle angle independently to keep the tie rod rigid
      // between the rack ball and outer steering joint (Ackermann-like).
      let angle = yaw
      for (let i = 0; i < 8; i++) {
        const slope = (error(angle + .0001, travel) - error(angle - .0001, travel)) / .0002
        if (Math.abs(slope) < 1e-6) break
        angle -= error(angle, travel) / slope
      }
      arm.node.rotation.y = angle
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
