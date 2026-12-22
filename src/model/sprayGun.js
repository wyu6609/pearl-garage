import { Color, CylinderGeometry, ExtrudeGeometry, Shape, Vector2 } from 'three'
import { hardware } from './trailWheels.js'

const alloy = 0xc2cbd2, steel = 0x626d7a, brass = 0xe7a84c, rubber = 0x20242c

// Millimetres from the fluid tip, spraying down -Z. The cup, air cap and
// trigger share one draw with the casting, including on the opposite axle.
export function makeSprayGun() {
  let fillCount
  const gun = hardware('Caliper spray gun', (box, pin, add) => {
    // Batch the paint first so changing the cup colour only touches this band.
    const fill = new CylinderGeometry(30, 25, 49, 24, 1, true)
    fillCount = fill.index.count
    add(fill, 0x979a9b, 0, 73.5, 49)
    const upright = (color, y, z, r, h, sides = 16) => pin(color, 0, y, z, r, h, sides, true)
    const resin = 0xf1f0e9
    upright(brass, 20, 49, 9, 17, 6)
    upright(steel, 29, 49, 11, 6)
    add(new CylinderGeometry(25, 10, 17, 24), resin, 0, 40.5, 49)
    add(new CylinderGeometry(32, 30, 19, 24), resin, 0, 107.5, 49)
    upright(rubber, 117, 49, 33, 3, 24)
    upright(steel, 121, 49, 35, 7, 24)
    upright(rubber, 125, 49, 31, 3, 24)
    upright(alloy, 129, 49, 6, 6)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++)
        box(resin, s * (26 + i), 58 + i * 9.8, 49, 0.9, 1.6, i % 2 ? 6 : 13)
    }

    // Concentric nozzle, fan horns and retaining ring.
    pin(rubber, 0, 0, 1, 1.7, 2)
    add(new CylinderGeometry(8, 3, 9, 16).rotateX(Math.PI / 2), brass, 0, 0, 5)
    for (const s of [-1, 1]) box(brass, 0, 11 * s, 8, 8, 6, 13, 1)
    pin(brass, 0, 0, 11, 15, 6)
    pin(steel, 0, 0, 19, 18, 11, 24)
    pin(alloy, 0, 0, 20, 18.5, 3, 24)
    pin(steel, 0, 0, 54, 12, 64)
    pin(alloy, 0, 0, 43, 14, 27)
    pin(alloy, 0, 0, 104, 15, 51)
    // Fan and needle adjustment knobs.
    for (const [y, z] of [[0, 128], [-22, 124]]) {
      pin(steel, 0, y, z, 10, 11, 6)
      pin(brass, 0, y, z + 12, 5, 15)
      pin(rubber, 0, y, z + 23, 10, 13)
      pin(brass, 0, y, z + 29, 10.5, 3)
      pin(steel, 0, y, z + 32, 8, 4)
    }

    // Bevel the side profiles across the grip width. Leave a real gap
    // between the curved trigger and the elastomer palm insert.
    function casting(color, width, bevel, profile) {
      const shape = new Shape(profile.map(([z, y]) => new Vector2(-z, y)))
      const depth = width - 2 * bevel
      const g = new ExtrudeGeometry(shape, {
        depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2,
      })
      add(g.rotateY(Math.PI / 2), color, -depth / 2, 0, 0)
    }
    casting(steel, 25, 3, [
      [78, 0], [122, 0], [128, -24], [120, -39], [136, -102], [110, -102],
      [96, -40], [89, -30], [78, -28],
    ])
    casting(rubber, 28, 3, [[97, -38], [118, -37], [132, -94], [110, -94]])
    casting(alloy, 13, 1.5, [
      [72, 3], [81, 3], [75, -27], [66, -42], [62, -58], [63, -73],
      [59, -73], [57, -58], [60, -40], [69, -24],
    ])
    pin(brass, 0, -22, 80, 4, 20)
    add(new CylinderGeometry(5, 5, 31, 12).rotateZ(Math.PI / 2), brass, 0, 0, 77)
    // Air inlet and hose quick-connect. Its free end points down at Y=-146.
    upright(alloy, -105, 125, 14, 9, 6)
    upright(brass, -115, 125, 8, 12)
    upright(steel, -127, 125, 10, 14)
    upright(brass, -135, 125, 10, 4)
    upright(rubber, -141, 125, 7, 10)
  })
  gun.geometry.userData.fillCount = fillCount
  return gun
}

// All four clones share this buffer. Update once when the target finish changes.
export function setSprayColor(gun, color) {
  const { attributes, userData } = gun.geometry
  const { r, g, b } = new Color(color)
  for (let i = 0; i < userData.fillCount; i++) attributes.color.setXYZ(i, r, g, b)
  attributes.color.needsUpdate = true
}
