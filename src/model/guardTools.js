import { Group, MathUtils } from 'three'
import { casting } from './trailRoof.js'
import { addRadiatorShield } from './underpinnings.js'
import { guardLift } from './guardLift.js'

const { smoothstep } = MathUtils
const rubber = 0x161920, red = 0xc82722, steel = 0xb8c1cc, iron = 0x414852

export function opacity(mesh, value) {
  const translucent = value < 1
  if (mesh.material.transparent !== translucent) mesh.material.needsUpdate = true
  mesh.material.transparent = translucent
  mesh.material.opacity = value
  mesh.material.depthWrite = !translucent
}

// The garage normally draws one flat underbody. For the service close-up
// use the inspection model's front cover and its eight original fixings.
export function guardTools(parent) {
  const root = new Group()
  root.name = 'Guard service tools'
  root.userData.tool = true
  parent.add(root)
  function tool(name, build) {
    const mesh = casting(name, tools => {
      tools.part(name, 0, 0, 0)
      build(tools)
    })
    root.add(mesh)
    return mesh
  }
  const panels = [], fasteners = []
  addRadiatorShield((_, name, g, color) => {
    const items = /bolt|washer|hex head/i.test(name) ? fasteners : panels
    items.push([color, g.scale(1000, 1000, 1000)])
  })
  const collect = items => ({ add }) => {
    for (const [color, g] of items) add(color, g)
  }
  const cover = tool('Front splash shield', collect(panels))
  const screws = tool('Undertray fasteners', collect(fasteners))
  const factory = (upper) => tool(upper ? 'Original upper bolts' : 'Original lower bolts', ({pin}) => {
    for (const s of [-1, 1]) for (const z of upper ? [400, 456] : [364]) {
      const x = upper ? -2070 : -1956
      pin(steel, x, 239, z * s, 5, 12, 'y')
      pin(iron, x, 232, z * s, 12, 3, 'y', 16)
      pin(steel, x, 226, z * s, 9, 10, 'y', 6)
    }
  })
  const top = factory(true), bottom = factory(false)

  const cart = tool('Guard jack carriage', ({box, pin}) => {
    for (const s of [-1, 1]) {
      box(red, 0, 53, 115 * s, 378, 34, 38, 6)
      for (const x of [-150, 150]) {
        pin(rubber, x, 30, s * 147, 30, 23, 'z', 18)
        pin(steel, x, 30, s * 147, 13, 28)
        pin(iron, x, 30, s * 147, 7, 33, 'z', 6)
      }
    }
    box(iron, 0, 57, 0, 182, 24, 220, 6)
    pin(red, 0, 115, 0, 56, 114, 'y', 18)
    pin(iron, 0, 172, 0, 58, 13, 'y', 18)
    box(red, -210, 145, 0, 238, 18, 21, 6, -0.67)
    box(rubber, -295, 214, 0, 76, 23, 25, 5, -0.67)
  })
  const ram = tool('Jack piston', ({pin}) => pin(steel, 0, 500, 0, 31, 1000, 'y', 16))
  const yoke = tool('Padded guard saddle', ({box}) => {
    box(iron, 0, -27, 0, 78, 29, 706, 4)
    for (const s of [-1, 1]) box(rubber, 0, -7, 315 * s, 96, 14, 68, 4)
  })
  const wrench = tool('Torque socket', ({pin, box}) => {
    pin(steel, 0, -15, 0, 14, 30, 'y', 16)
    pin(iron, 0, -37, 0, 7, 19, 'y')
    pin(red, 0, -91, 0, 28, 94, 'y', 16)
    for (const y of [-51, -61, -67, -137]) pin(rubber, 0, y, 0, 29, 4, 'y', 16)
    box(rubber, 0, -98, -68, 29, 38, 101, 6)
    box(red, 0, -102, -120, 56, 83, 23, 6)
    box(iron, 0, -102, -135, 55, 81, 13, 4)
  })
  function drop(mesh, p, a, b, distance) {
    const u = smoothstep(p, a, b)
    mesh.visible = u < 1
    mesh.position.y = -distance * u
    opacity(mesh, 1 - smoothstep(u, 0.61, 1))
  }
  function update(p, hoop, ride) {
    root.visible = true
    drop(screws, p, 0.078, 0.119, 0.091)
    drop(cover, p, 0.119, 0.178, 0.237)
    drop(top, p, 0.181, 0.212, 0.104)
    drop(bottom, p, 0.299, 0.328, 0.106)
    const release = smoothstep(p, 0.686, 0.735)
    const floor = -guardLift(p) - ride
    const x = hoop.x + 0.198 - 0.18 * release
    const height = hoop.y - 0.197 - 0.22 * release
    const visible = smoothstep(p, 0.32, 0.352) * (1 - release)
    for (const part of [cart, ram, yoke]) {
      part.visible = visible > 0
      opacity(part, visible)
    }
    cart.position.set(x, floor, 0)
    ram.position.set(x, floor + 0.157, 0)
    ram.scale.y = Math.max(0, height - floor - 0.19)
    yoke.position.set(x, height, 0)
    const pass = p < 0.657 ? 0.63 : 0.657
    const stroke = smoothstep(p, pass - 0.005, pass + 0.007) * (1 - smoothstep(p, pass + 0.019, pass + 0.027))
    wrench.visible = stroke > 0
    opacity(wrench, stroke)
    wrench.position.set(p < 0.657 ? -1.956 : -2.09, (p < 0.657 ? 0.222 : 0.2) - 0.095 * (1 - stroke), 0.364)
  }
  return { root, update }
}
