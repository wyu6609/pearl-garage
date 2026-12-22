import { Group, MathUtils } from 'three'
import { axle, ballX } from '../towing.js'
import { casting } from './trailRoof.js'

const { smoothstep } = MathUtils
const red = 0xc62024, base = 0x353b44, steel = 0x8e98a2, zinc = 0xd6dce1
const rubber = 0x12171b, yellow = 0xf3b726
const sides = [-1, 1]
const span = 0.68
const anchor = -span / 2
const bearing = 0.044

export function guardLift(progress) {
  return 0.55 * smoothstep(progress, 0, 0.08) * (1 - smoothstep(progress, 0.91, 1))
}

function deck({ box, pin }) {
  box(base, 0, -14, 0, 790, 20, 435, 4)
  box(rubber, 0, -3, 0, 438, 6, 396, 2)
  for (const sign of sides) {
    // Grip bars and high-visibility tape at the drive-on edges.
    for (let i = 0; i < 6; i++) box(steel, sign * (234 + 24 * i), -2, 0, 12, 4, 383)
    box(yellow, sign * 382, -2, 0, 18, 4, 420)
    box(red, 0, -39, 204 * sign, 780, 37, 17, 3)
    box(rubber, 0, -44, 213 * sign, 728, 17, 2)
    for (const x of [-372, 372]) pin(zinc, x, -39, sign * 213, 7, 5, 'z', 6)
  }
}

function foot({ box, pin }) {
  for (const s of sides) {
    box(base, 0, 15, s * 177, 786, 25, 82, 4)
    box(rubber, 0, 44, s * 205, 758, 34, 12, 3)
    box(steel, 0, 44, s * 212, 726, 12, 2)
    box(base, s * 347, 14, 0, 58, 22, 305, 3)
    for (const x of [-354, 354]) {
      box(rubber, x, 3, s * 177, 65, 6, 78)
      pin(steel, x, 28, s * 149, 10, 4, 'y', 10)
      pin(zinc, x, 34, s * 149, 8, 9, 'y', 6)
    }
  }
}

// Both pairs of links have fixed pin-to-pin lengths. The upper and lower
// pin on one end are captive while the opposite pins slide in the channels.
function arms({ box, pin }, outer) {
  for (const s of sides) {
    const z = (outer ? 184 : 151) * s
    box(red, 0, 0, z, 682, 42, 27, 5)
    box(0x971518, 0, 0, z + s * 14, 595, 15, 2)
    for (const x of [-340, 340]) {
      pin(red, x, 0, z, 21, 28, 'z', 16)
      pin(steel, x, 0, s * 176, 12, 80, 'z', 12)
      pin(zinc, x, 0, s * 214, 8, 7, 'z', 6)
    }
    if (outer) {
      pin(base, 0, 0, s * 168, 23, 67, 'z', 16)
      pin(steel, 0, 0, s * 201, 15, 6, 'z', 16)
      pin(zinc, 0, 0, s * 209, 11, 12, 'z', 6)
    }
  }
  pin(base, outer ? 190 : -190, 0, 0, 14, outer ? 370 : 298, 'z', 12)
}

function fixture() {
  const root = new Group()
  function part(name, build) {
    const mesh = casting(name, tools => {
      tools.part(name, 0, 0, 0)
      build(tools)
    })
    root.add(mesh)
  }
  part('Non-slip wheel platform', deck)
  part('Lift base', foot)
  part('Outer scissor arms', tools => arms(tools, true))
  part('Inner scissor arms', tools => arms(tools, false))
  return root
}

export function makeGuardLift() {
  const root = new Group()
  root.name = 'Guard scissor lifts'
  root.userData.tool = true
  root.visible = false
  let assembly, previous
  function platform(x, z) {
    const corner = assembly.clone()
    corner.position.set(x, 0, z)
    root.add(corner)
  }
  function update(progress, rideHeight = 0, towing = false) {
    const height = guardLift(progress)
    root.visible = height > 0
    if (!root.visible) return
    root.position.y = -rideHeight
    if (height === previous && root.children.length === (towing ? 6 : 4)) return
    previous = height
    if (!assembly) {
      assembly = fixture()
      for (const x of sides) for (const z of sides) platform(x * 1.345, z * 0.83)
    }
    if (towing && root.children.length === 4) {
      for (const z of sides) platform(ballX + axle, z * 0.884)
    } else if (!towing && root.children.length === 6) {
      root.remove(...root.children.slice(4))
    }
    // The collapsed stack emerges flush from the garage floor. Once the
    // stack clears the floor, only the scissor pins move.
    const depth = Math.max(height, 0.17)
    root.scale.y = height / depth
    const show = smoothstep(height, 0, 0.032)
    const angle = Math.asin((depth - 2 * bearing) / span)
    const middle = anchor + Math.cos(angle) * span / 2
    for (const corner of root.children) {
      corner.scale.set(show, 1, show)
      const [, floor, outer, inner] = corner.children
      floor.position.y = -depth
      outer.position.set(middle, -depth / 2, 0)
      inner.position.copy(outer.position)
      outer.rotation.z = angle
      inner.rotation.z = -angle
    }
  }
  function dispose() {
    root.removeFromParent()
    // All platforms share the same buffers and materials.
    for (const mesh of assembly?.children ?? []) {
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
  return { root, update, dispose }
}
