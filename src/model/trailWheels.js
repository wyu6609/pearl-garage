import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ko2Lugs, ko2Offset, ko2Radius } from './ko2.js'

const { smoothstep, lerp, clamp } = T.MathUtils
const stockRadius = 0.364
const inch = 0.0254
const suspension = 2 * inch
export const trailLift = suspension + (ko2Radius - stockRadius)
const steel = 0x939da9,
  black = 0x22262e,
  red = 0xcf281f,
  amber = 0xffb71a

// Millimetres in the fixture's local frame. A single batch per moving part
// lets the four corners share the same tool and lift geometry.
export function hardware(name, build) {
  const parts = []
  function add(g, color, x, y, z) {
    g.translate(x, y, z)
    const c = new T.Color(color)
    const rgb = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < rgb.count; i++) rgb.setXYZ(i, c.r, c.g, c.b)
    g.setAttribute('color', rgb)
    parts.push(g.index ? g.toNonIndexed() : g)
  }
  function box(color, x, y, z, w, h, d, r = 0) {
    add(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), color, x, y, z)
  }
  function pin(color, x, y, z, radius, length, n = 16, upright = false) {
    const g = new T.CylinderGeometry(radius, radius, length, n)
    if (!upright) g.rotateX(Math.PI / 2)
    add(g, color, x, y, z)
  }
  build(box, pin, add)
  const geometry = mergeGeometries(parts).scale(0.001, 0.001, 0.001)
  const finish = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.34,
  })
  const mesh = new T.Mesh(geometry, finish)
  mesh.name = name
  return mesh
}

export function makeImpactWrench() {
  const body = hardware('Cordless impact wrench', (box, pin) => {
    // Rubber boots, alloy hammer case, air slots and a slide-in battery.
    pin(steel, 0, 0, 78, 30, 60)
    pin(black, 0, 0, 52, 29, 10)
    pin(black, 0, 0, 101, 39, 11)
    pin(red, 0, 0, 143, 41, 76)
    pin(black, 0, 0, 183, 39, 14)
    pin(red, 0, 0, 191, 30, 5)
    pin(black, 0, 0, 194, 20, 3)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) box(black, s * 39, 0, 149 + 7 * i, 5, 21, 3, 1)
      box(black, s * 40.5, 0, 124, 4, 24, 29, 2)
      box(steel, s * 43, 3, 124, 2, 3, 18)
      box(steel, s * 43, -3, 122, 2, 2, 14)
    }
    box(red, 0, -48, 139, 57, 77, 59, 12)
    box(black, 0, -97, 142, 43, 103, 51, 10)
    box(black, 0, -58, 106, 33, 26, 21, 4)
    box(red, 0, -139, 132, 67, 35, 81, 8)
    box(black, 0, -166, 124, 81, 47, 111, 7)
    box(red, 0, -161, 124, 82, 21, 104, 4)
    box(black, 0, -159, 71, 47, 15, 6, 2)
    for (let i = 0; i < 3; i++) box(0xa7f367, 11 * (i - 1), -159, 67, 7, 5, 2)
  })
  const socket = hardware('Rotating deep socket', (box, pin) => {
    pin(black, 0, 0, 15, 15, 46)
    pin(steel, 0, 0, 20, 15.4, 17)
    pin(steel, 0, 0, 44, 10, 17, 6)
    box(amber, 0, 15, 12, 4, 2, 36)
  })
  return { body, socket }
}

function tools({ inches, clock, key }, lugs) {
  const { body, socket } = makeImpactWrench()
  const nut = hardware('Threaded lug', (box, pin) => {
    pin(steel, 0, 0, -19, 13.3, 7)
    pin(steel, 0, 0, -8, 12.15, 16, 6)
  })
  const studs = hardware('Wheel hub and studs', (box, pin) => {
    pin(black, 0, 0, 17, 30, 46)
    pin(steel, 0, 0, 41, 22, 4)
    pin(black, 0, 0, 47, 16, 11, 6)
    for (const [x, y] of ko2Lugs) {
      pin(steel, x * 1000, y * 1000, 43, 6, 64)
      for (let z = 57; z < 76; z += 3) pin(black, x * 1000, y * 1000, z, 6.15, 0.8, 12)
    }
  })
  // Bolt pattern and pilot match the rotor hat. The ring sits between
  // the 30 mm rotor face and the alloy mounting pad on the four road wheels.
  const spacer = hardware(inches + '-inch wheel spacer', (_, pin, add) => {
    const turn = 2 * Math.PI
    const depth = inches * inch * 1000
    function ring(z, thickness, holeRadius) {
      const plate = new T.Shape().absarc(0, 0, 83, 0, turn)
      plate.holes.push(new T.Path().absarc(0, 0, 31, 0, turn, true))
      for (const [x, y] of ko2Lugs) {
        plate.holes.push(new T.Path().absarc(x * 1000, y * 1000, holeRadius, 0, turn, true))
      }
      const disc = new T.ExtrudeGeometry(plate, {
        depth: thickness,
        curveSegments: 16,
        bevelEnabled: false,
      })
      add(disc, 0x59616b, 0, 0, z)
    }
    if (clock) {
      // The original studs end 45 mm out from the rotor. Recess their
      // retaining nuts below the new mounting face and center the rim
      // on a stepped pilot that clears the bevel inside its center bore.
      ring(0, 26, 7.25)
      ring(26, depth - 26, 15)
      for (const [x, y] of ko2Lugs) {
        pin(steel, x * 1000, y * 1000, 35, 12, 18, 6)
      }
      const profile = [
        [31, -3], [31, 0], [28.4, 0], [28.4, 9], [27.6, 10], [25, 10], [25, -3], [31, -3],
      ]
      const lip = new T.LatheGeometry(profile.map(([r, z]) => new T.Vector2(r, z)), 64)
      add(lip.rotateX(Math.PI / 2), steel, 0, 0, depth)
    } else {
      ring(0, depth, 7.25)
    }
    for (const z of [1.5, depth - 1.5]) {
      add(new T.TorusGeometry(83, 0.8, 6, 64), steel, 0, 0, z)
    }
    // Keep the stud tip just below the end of the closed lug nut.
    const length = clock ? 35 : 45
    for (const [x, y] of lugs) {
      pin(steel, x * 1000, y * 1000, depth + length / 2, 6, length)
      for (let z = length - 18; z <= length; z += 3)
        pin(black, x * 1000, y * 1000, depth + z, 6.15, 0.8, 12)
    }
  })
  spacer.userData[key] = 'spacer'
  // The knuckle and CV boot stay inboard with the stationary caliper as
  // the rim comes off. The rotor still turns with the five wheel studs.
  const knuckle = hardware('Hub carrier and half shaft', (box, pin) => {
    pin(0x495160, 0, 0, -21, 58, 70)
    pin(black, 0, 0, -83, 40, 66)
    box(0x434b52, 0, 2, -86, 63, 175, 78, 10)
    box(black, 0, -68, -209, 72, 34, 293, 7)
    pin(steel, 0, 0, -230, 16, 266)
    for (let i = 0; i < 6; i++) pin(black, 0, 0, -128 - i * 12, 51 - i * 4, 11)
  })
  const jack = hardware('Hydraulic support', (box, pin) => {
    box(black, 0, 10, 0, 198, 18, 178, 6)
    box(red, 0, 23, 0, 189, 19, 163, 4)
    pin(black, 0, 43, 0, 73, 24, 16, true)
    pin(red, 0, 106, 0, 57, 121, 16, true)
    pin(amber, 0, 123, 0, 58, 24, 16, true)
    pin(black, 0, 169, 0, 60, 18, 16, true)
    for (const x of [-72, 72]) for (const z of [-59, 59]) pin(steel, x, 36, z, 9, 8, 6, true)
  })
  const ram = hardware('Telescopic ram', (box, pin) => {
    pin(steel, 0, 0, 0, 34, 214, 16, true)
    pin(black, 0, 105, 0, 42, 13, 16, true)
  })
  const pad = hardware('Sill pad', (box, pin) => {
    pin(steel, 0, -68, 0, 25, 106, 16, true)
    box(red, 0, -23, 0, 107, 18, 94, 5)
    box(black, 0, -9, 0, 115, 18, 102, 4)
  })
  const shadow = new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2)
  const colors = new Float32Array(shadow.attributes.position.count * 4)
  colors[3] = 0.58
  shadow.setAttribute('color', new T.BufferAttribute(colors, 4))
  const contact = new T.Mesh(
    shadow,
    new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  )
  contact.name = 'Tire contact'
  return { body, socket, nut, studs, spacer, knuckle, jack, ram, pad, contact }
}

// One powered socket visits all five lugs in a star pattern. Reversing
// the same trajectory seats and torques them on the replacement wheel.
function fasteners(kit, lugs, offset) {
  const root = new T.Group()
  const wrench = kit.body.clone()
  const socket = kit.socket.clone()
  wrench.add(socket)
  const star = [0, 2, 4, 1, 3]
  const standard = star.map((i) => ko2Lugs[i])
  const replacement = star.map((i) => lugs[i])
  const nuts = star.map(() => kit.nut.clone())
  root.add(wrench, ...nuts)
  function update(t, fitting) {
    root.visible = t >= 0.1 && t < 0.32
    if (!root.visible) return
    const order = fitting ? replacement : standard
    const sequence = Math.max(0, (t - 0.12) / 0.04)
    const index = Math.min(4, Math.floor(sequence))
    const u = sequence - index
    const [x, y, z] = order[index]
    const [nx, ny] = order[(index + 1) % 5]
    const tip = fitting ? z + offset : 0.0855
    const spin = smoothstep(u, 0.21, 0.61)
    const pull = 0.019 * spin + 0.082 * smoothstep(u, 0.57, 0.78)
    const shift = index === 4 ? 0 : smoothstep(u, 0.73, 1)
    const entry = 1 - smoothstep(t, 0.1, 0.128)
    const exit = smoothstep(t, 0.31, 0.32)
    wrench.position.set(
      lerp(x, nx, shift),
      lerp(y, ny, shift),
      tip + pull + 0.101 * (1 - smoothstep(u, 0, 0.22)) + 0.36 * (entry + exit),
    )
    wrench.scale.setScalar(Math.max(0.001, 1 - entry - exit))
    socket.rotation.z = spin * Math.PI * 12
    wrench.rotation.z = 0.25 + 0.023 * Math.sin(spin * Math.PI * 10)
    for (const [j, nut] of nuts.entries()) {
      nut.visible = j > index || (j === index && u < 0.75)
      nut.position.set(order[j][0], order[j][1], tip + (j === index ? pull : 0))
      nut.rotation.z = j === index ? socket.rotation.z : 0
    }
  }
  return { root, update }
}

// Materials are shared between the four changing wheels, but independent of
// Pearl's original finish and the spare bolted to the swing-away carrier.
function changeSet(group) {
  const materials = new Map()
  group.traverse((mesh) => {
    if (!mesh.material) return
    if (!materials.has(mesh.material)) materials.set(mesh.material, mesh.material.clone())
    mesh.material = materials.get(mesh.material)
  })
  return {
    group,
    fade(out) {
      const opacity = 1 - smoothstep(out, 0.82, 1)
      for (const mat of materials.values()) {
        mat.opacity = opacity
        mat.transparent = opacity < 1
      }
    },
    dispose() {
      for (const mat of materials.values()) mat.dispose()
    },
  }
}

const trailFit = {
  radius: ko2Radius,
  offset: ko2Offset,
  bodyLift: trailLift,
  lugs: ko2Lugs,
  spacer: { inches: 1, key: 'ko2', clock: 0 },
}

// Both wheel packages use the same jacks, five-stud hubs and torque sequence.
export function makeTrailWheels(wheels, template, fitment = trailFit) {
  const { radius: tireRadius, bodyLift, spacer: adapter } = fitment
  const { clock, inches } = adapter
  const offset = fitment.offset + inches * inch
  const lugs = fitment.lugs.map(([x, y, z]) => [
    x * Math.cos(clock) - y * Math.sin(clock),
    x * Math.sin(clock) + y * Math.cos(clock),
    z,
  ])
  const kit = tools(adapter, lugs)
  const stock = new T.Group()
  stock.name = 'SE wheel withdrawal'
  const rotor = wheels.getObjectByName('Brake rotor')
  for (const mesh of rotor.parent.children) if (mesh !== rotor) stock.add(mesh.clone())
  const old = changeSet(stock)
  const next = changeSet(template.clone())
  const corners = wheels.children.map((hub) => {
    const rim = hub.getObjectByName('Brake rotor').parent
    const originals = rim.children
      .filter((m) => m.name !== 'Brake rotor')
      .map((m) => [m, m.visible])
    const strut = hub.getObjectByName('SE front coil')?.parent ?? hub.getObjectByName('Rear SE coil spring and damper')
    const start = strut?.position.y
    const base = hub.position.y
    const direction = Math.sign(hub.position.x * hub.position.z)
    const fixture = new T.Group()
    fixture.name = 'Wheel lift'
    const jack = kit.jack.clone(),
      ram = kit.ram.clone(),
      pad = kit.pad.clone()
    const stockContact = kit.contact.clone(),
      newContact = kit.contact.clone()
    jack.add(ram, pad)
    fixture.add(jack, stockContact, newContact, kit.knuckle.clone())
    const change = new T.Group()
    change.name = 'Wheel service'
    const tool = fasteners(kit, lugs, offset)
    const spacer = kit.spacer.clone()
    const before = old.group.clone(),
      after = next.group.clone()
    const stockNuts = before.getObjectByName('Lug nuts'),
      newNuts = after.getObjectByName('Lug nuts')
    change.add(before, kit.studs.clone(), tool.root)
    function reset() {
      fixture.removeFromParent()
      change.removeFromParent()
      after.removeFromParent()
      spacer.removeFromParent()
      hub.position.y = base
      if (strut) strut.position.y = start
      for (const [mesh, visible] of originals) mesh.visible = visible
    }
    // Withdraw axially before dropping onto the floor. The old wheels roll
    // towards the bumpers, the new pair approach from beside the rockers.
    function move(wheel, contact, out, incoming) {
      contact.visible = false
      wheel.visible = out < 1
      if (!wheel.visible) return
      const radius = incoming ? tireRadius : stockRadius
      const release = smoothstep(out, 0.01, 0.45)
      const lower = smoothstep(out, 0.36, 0.6)
      const dx = direction * (incoming ? -0.85 : 1.17) * smoothstep(out, 0.57, 1)
      wheel.position.set(
        dx,
        (radius - hub.position.y) * lower,
        (incoming ? offset : 0) + 0.46 * release,
      )
      wheel.rotation.z = (incoming ? clock : 0) - dx / radius
      if (out > 0) {
        contact.visible = true
        contact.position.set(dx, 0.003 - hub.position.y, wheel.position.z)
        contact.scale
          .set(0.35, 0.001, 0.217)
          .multiplyScalar(release * (1 - smoothstep(out, 0.82, 1)))
      }
    }
    function show(t, raise, lift, withdraw, fit) {
      if (!t) return reset()
      if (!after.parent) {
        rim.add(after)
        rim.add(spacer)
        for (const [mesh] of originals) mesh.visible = false
      }
      hub.position.y = base + raise
      if (strut) strut.position.y = start + lift - raise
      // Slide on after the SE wheel clears the axle. Keep the spacer on
      // the rotating hub as the replacement wheel approaches and seats.
      const seat = smoothstep(t, 0.45, 0.56)
      spacer.visible = seat > 0
      spacer.position.z = 0.03 + 0.265 * (1 - seat)
      move(after, newContact, fit, true)
      newNuts.visible = 1 - t < 0.1
      if (t === 1) {
        fixture.removeFromParent()
        change.removeFromParent()
        return
      }
      if (!change.parent) {
        rim.add(change)
        hub.add(fixture)
      }
      const rise = smoothstep(t, 0, 0.025) * (1 - smoothstep(t, 0.973, 1))
      jack.position.set(-0.674 * direction, -hub.position.y, -0.008)
      jack.scale.setScalar(Math.max(0.001, rise))
      ram.position.y = 0.112 + lift * 0.7
      pad.position.y = 0.265 + lift
      move(before, stockContact, withdraw, false)
      stockNuts.visible = t < 0.1
      tool.update(Math.min(t, 1 - t), t > 0.5)
    }
    return show
  })
  let previous = 0
  let previousTarget = bodyLift
  let lift = 0
  function update(progress, exchange = false, targetLift = bodyLift) {
    const t = clamp(progress, 0, 1)
    if (previous === t && previousTarget === targetLift) return lift
    previous = t
    previousTarget = targetLift
    const rise = smoothstep(t, 0.025, 0.115)
    const settle = smoothstep(t, 0.885, 0.973)
    const raise = 0.1192 * (rise - settle) + (tireRadius - stockRadius) * settle
    // The jacks reach the same service height before settling onto the
    // selected suspension. Only the change in tire radius raises the hubs.
    lift = (0.1192 + suspension) * (rise - settle) + targetLift * settle
    // A Sport/KO2 exchange has no stock tires rolling across the floor.
    // Leave the hub completely clear for the Sport paint pass at 0.45.
    const withdraw = exchange ? 1 : clamp((t - 0.32) / (adapter.key === 'sportWheel' ? 0.13 : 0.17), 0, 1)
    const fit = clamp((0.68 - t) / 0.17, 0, 1)
    const alpha = smoothstep(t, 0.45, 0.475)
    kit.spacer.material.opacity = alpha
    kit.spacer.material.transparent = alpha < 1
    old.fade(withdraw)
    next.fade(fit)
    for (const show of corners) show(t, raise, lift, withdraw, fit)
    if (t >= 0.5) wheels.userData.rollingRadius = tireRadius
    else delete wheels.userData.rollingRadius
    return lift
  }
  return {
    update,
    dispose() {
      update(0)
      old.dispose()
      next.dispose()
      for (const part of Object.values(kit)) {
        part.geometry.dispose()
        part.material.dispose()
      }
    },
  }
}
