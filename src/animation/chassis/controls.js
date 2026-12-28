import * as T from 'three'
import { steel, bright, cast, rubber, copper, brass } from './parts.js'

// Pearl Unreal's Accelerator.mjs hard points. The bent rod is a rigid lever.
// Its follower slides in a guide behind the tread, whose axis changes with
// pedal angle. Intersect that guide with the lever's fixed-radius circle.
export function accelerator(parent, parts) {
  const heel = [-650, 454, 266],
    pivot = [-828, 716, 266]
  const fixed = parts(parent, 'Pedal bracket')
  fixed.box(cast, [-657, 447, 266], [52, 8, 106], 3)
  fixed.rod(bright, [-650, 454, 232], [-650, 454, 300], 5)
  fixed.box(rubber, [-839, 715, 263], [42, 97, 47], 9)
  fixed.box(cast, [-861, 706, 266], [6, 115, 68], 2)
  fixed.box(cast, [-819, 771, 266], [22, 28, 28], 4)
  fixed.box(0x167969, [-844, 725, 290], [14, 52, 3], 1)
  for (let i = -2; i <= 2; i++) {
    fixed.box(brass, [-844, 723 + i * 6, 292], [8, 2, 1])
    fixed.tube(
      [copper, 0x28b1ea, brass, 0xeb5948, 0x35b58d][i + 2],
      [
        [-818, 785, 266 + i * 3],
        [-817, 795, 266 + i * 3],
        [-810, 805, 266 + i * 3],
      ],
      1.2,
      8,
    )
  }
  for (const s of [-1, 1]) {
    fixed.rod(bright, [-663, 450, 266 + 40 * s], [-663, 461, 266 + 40 * s], 7, 6)
    fixed.rod(steel, [-854, 718, 266], [-850, 718, 266 + 41 * s], 11)
    fixed.rod(bright, [-857, 718, 266 + 39 * s], [-843, 718, 266 + 39 * s], 6, 6)
  }
  // Heel hinge, bolted sensor housing, cable strain relief and return stop.
  fixed.rod(cast, [-650, 454, 225], [-650, 454, 307], 9, 28)
  for (const z of [225, 307]) fixed.rod(bright, [-650, 454, z - 3], [-650, 454, z + 3], 12, 24)
  fixed.box(cast, [-821, 782, 266], [31, 24, 36], 5)
  fixed.box(rubber, [-808, 799, 266], [15, 22, 28], 3)
  for (const y of [689, 741]) fixed.rod(bright, [-862, y, 266], [-848, y, 266], 7, 6)
  fixed.rod(steel, [-828,716,288], [-828,716,302], 12, 24)
  fixed.tube(bright, Array.from({length: 73}, (_, i) => [
    -828 + 15 * Math.cos(i * Math.PI / 8),
    716 + 15 * Math.sin(i * Math.PI / 8),
    291 + i / 6,
  ]), 1.15, 72)
  fixed.box(rubber, [-813, 797, 266], [10, 8, 33], 2)
  fixed.finish(0.17)
  const pad = parts(parent, 'Accelerator tread', heel)
  const tip = (x, y, z = 0) => [
    heel[0] + x * Math.cos(0.56) - y * Math.sin(0.56),
    heel[1] + x * Math.sin(0.56) + y * Math.cos(0.56),
    266 + z,
  ]
  pad.box(rubber, tip(0, 90), [16, 180, 56], 6, 0.56)
  for (let i = -4; i <= 4; i++) pad.box(cast, tip(9, 91, i * 5.6), [3, 126, 3.5], 1.4, 0.56)
  for (let i = 0; i < 4; i++)
    for (const y of [14 + i * 4.5, 154 + i * 4.5]) pad.box(cast, tip(9, y), [3, 2.5, 48], 1, 0.56)
  for (const y of [120, 154]) pad.box(cast, tip(-15, y), [18, 4, 34], 1, 0.56)
  pad.box(cast, tip(-24, 137), [4, 36, 33], 1, 0.56)
  pad.box(steel, tip(-9, 90), [2, 170, 49], 3, 0.56)
  for (const z of [-19, 19]) pad.box(cast, tip(-13, 66, z), [10, 97, 5], 2, 0.56)
  pad.finish(0.08, 0.56)
  const rocker = parts(parent, 'Sensor rocker', pivot)
  const [x, y] = tip(-16, 133)
  rocker.tube(
    bright,
    [
      [-828, 716, 307],
      [-805, 647, 307],
      [-780, 614, 307],
      [x - 5, y + 5, 307],
      [x, y, 302],
      [x, y, 254],
    ],
    5,
    48,
  )
  rocker.rod(cast, [-828, 716, 307], [-805, 647, 307], 13, 24, 7)
  rocker.rod(bright, [-828, 716, 242], [-828, 716, 317], 6)
  rocker.rod(brass, [-828, 716, 282], [-828, 716, 288], 19)
  rocker.rod(copper, [-818, 716, 288], [-818, 716, 291], 5)
  rocker.rod(brass, [x, y, 254], [x, y, 283], 6)
  rocker.rod(steel, [-828, 716, 312], [-828, 716, 320], 10, 6)
  rocker.rod(rubber, [x, y, 258], [x, y, 278], 6, 28)
  rocker.finish()
  const rest = new T.Vector2(x - pivot[0], y - pivot[1])
  const normal = new T.Vector2()
  return (t) => {
    // The film first presses at 57.15 s. Hold briefly at the end of travel.
    const phase = T.MathUtils.euclideanModulo(t - 57.15, 4)
    const press = 0.21 * (T.MathUtils.smoothstep(phase, 0, 2) - T.MathUtils.smoothstep(phase, 2.8, 4))
    pad.node.rotation.z = press
    normal.set(Math.cos(0.56 + press), Math.sin(0.56 + press))
    const distance = 178 * normal.x - 262 * normal.y - 16
    rocker.node.rotation.z = 0.56 + press - Math.acos(distance / rest.length()) - Math.atan2(rest.y, rest.x)
  }
}

// Cutaway through the booster and ABS actuator. The two copper pulses follow
// the master circuits to the valve block when the brake pedal is pressed.
export function hydraulics(parent, parts) {
  const fixed = parts(parent, 'Brake booster')
  const pedal = parts(parent, 'Brake pedal', [-812, 770, 423])
  const rod = parts(parent, 'Master pistons')
  const spring = parts(parent, 'Return spring', [-1139, 698, 423])
  for (const s of [-1, 1]) {
    fixed.box(steel, [-884, 749, 423 + s * 33], [179, 76, 6], 3)
    fixed.rod(bright, [-812, 770, 423 + s * 24], [-812, 770, 423 + s * 42], 13)
    pedal.rod(brass, [-812,770,423 + s * 17], [-812,770,423 + s * 23], 16, 24)
  }
  fixed.rod(bright, [-812, 770, 376], [-812, 770, 470], 7)
  fixed.rod(cast, [-812, 770, 468], [-812, 770, 484], 24)
  pedal.rod(steel, [-812,770,405], [-812,770,441], 14, 28)
  // Stamped channel with a bent toe and a reinforced clevis eye.
  for (const [x,y,dx,dy] of [[-812,770,15,-40],[-797,730,0,-110],[-797,620,90,-26]]) {
    const angle = Math.atan2(dx, -dy)
    const length = Math.hypot(dx,dy) + 8
    for (const z of [-8,8]) {
      pedal.box(steel, [x+dx/2,y+dy/2,423+z], [23,length,4], 1.5, angle)
    }
    pedal.box(cast, [x+dx/2-9*Math.cos(angle),y+dy/2-9*Math.sin(angle),423],
      [4,length,18], 1.5, angle)
  }
  pedal.rod(cast, [-797,698,411], [-797,698,435], 13, 24)
  pedal.rod(brass, [-797, 698, 402], [-797, 698, 444], 6)
  pedal.box(cast, [-707, 594, 423], [24, 79, 126], 5)
  pedal.box(rubber, [-696,594,423], [8,80,127], 4)
  for (let i = -2; i <= 2; i++) {
    for (const s of [-1,1]) pedal.box(0x30383e, [-690,594+13*i,423+s*29], [6,8,54], 2)
  }
  pedal.box(steel, [-717, 594, 423], [8, 73, 121], 4)
  for (const z of [-44, 44]) pedal.rod(bright, [-725, 594, 423 + z], [-710, 594, 423 + z], 5, 6)
  pedal.finish(0.2)
  const pushrod = parts(parent, 'Brake pushrod and clevis', [-985, 698, 423])
  pushrod.rod(steel, [-985, 698, 423], [-818, 698, 423], 7, 24)
  pushrod.box(steel, [-820,698,423], [9,20,37], 3)
  pushrod.rod(bright, [-840,698,423], [-829,698,423], 12, 6)
  for (const z of [407, 439]) {
    pushrod.box(steel, [-806, 698, z], [28, 20, 5], 3)
    pushrod.rod(bright, [-797, 698, z - 4], [-797, 698, z + 4], 9, 24)
  }
  pushrod.finish()
  fixed.rod(rubber, [-980, 698, 423], [-949, 698, 423], 19, 28, 10)
  fixed.box(cast, [-805, 725, 464], [33, 33, 20], 4)
  fixed.rod(bright, [-805, 725, 449], [-805, 725, 478], 5, 12)
  fixed.box(steel, [-980, 698, 423], [13, 98, 103], 6)
  fixed.box(bright, [-1100, 751, 437], [140, 49, 91], 7)
  fixed.box(0xe5e3cf, [-1100, 812, 423], [127, 60, 76], 12)
  fixed.box(brass, [-1096, 803, 462], [66, 14, 3], 1)
  fixed.rod(rubber, [-1130, 839, 423], [-1130, 867, 423], 28)
  fixed.rod(steel, [-1179, 698, 423], [-1166, 698, 423], 22, 8)
  if (!fixed.ready) {
    for (const a of [-1175, -1150, -1092, -1027, -998])
      fixed.add(steel, new T.TorusGeometry(29, 4, 8, 30).rotateY(Math.PI / 2).translate(a, 698, 423))
  }
  for (const x of [-1005, -1084]) {
    rod.rod(bright, [x - 23, 698, 423], [x + 23, 698, 423], 14)
    for (const b of [-21, 12]) {
      rod.rod(rubber, [x + b, 698, 423], [x + b + 5, 698, 423], 17)
      rod.rod(brass, [x + b + 5, 698, 423], [x + b + 8, 698, 423], 16)
    }
    const coil = x < -1050 ? spring : rod
    coil.tube(
      bright,
      Array.from({ length: 73 }, (_, i) => [
        x - 55 + (32 * i) / 72,
        698 + 11 * Math.cos((i * Math.PI) / 6),
        423 + 11 * Math.sin((i * Math.PI) / 6),
      ]),
      1.4,
      72,
    )
  }
  spring.finish()
  rod.finish()
  fixed.box(cast, [-1103, 675, -308], [181, 7, 153], 3)
  fixed.box(steel, [-1087, 735, -308], [76, 98, 126], 8)
  fixed.box(0x137e70, [-1044, 735, -308], [5, 65, 91])
  for (let i = 0; i < 4; i++) {
    const z = -349 + i * 27.5
    fixed.rod(brass, [-1108, 779, z], [-1108, 795, z], 7, 6)
    fixed.box(rubber, [-1039, 735, z], [5, 22, 14])
  }
  for (const [z, y] of [
    [266, 727],
    [-308, 735],
  ]) {
    fixed.rod(cast, [-1190, y, z], [-1116, y, z], 31)
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5,
        b = y + 29 * Math.cos(a),
        c = z + 29 * Math.sin(a)
      fixed.rod(copper, [-1185, b, c], [-1126, b, c], 5)
    }
    fixed.rod(steel, [-1123, y, z], [-1113, y, z], 36)
  }
  fixed.box(steel, [-1068, 727, 266], [92, 76, 86], 8)
  fixed.tube(
    rubber,
    [
      [-1126, 805, 390],
      [-1125, 798, 332],
      [-1064, 792, 279],
      [-1055, 767, 273],
    ],
    8,
  )
  fixed.tube(
    0x2d808b,
    [
      [-835, 762, 476],
      [-901, 747, 486],
      [-944, 778, 521],
      [-1082, 772, 515],
      [-1173, 749, 495],
    ],
    4,
  )
  fixed.tube(
    cast,
    [
      [-1173, 749, 495],
      [-1193, 800, 486],
      [-1154, 863, 355],
      [-1155, 860, 0],
      [-1154, 849, -202],
      [-1054, 820, -219],
      [-1044, 735, -249],
    ],
    6,
  )
  const pulses = [-329, -284].map((z, i) => {
    const x = -1068 - i * 38
    const path = fixed.tube(
      bright,
      [
        [x, 750, 400],
        [x, 750, 356],
        [x, 815, 325],
        [x, 818, -127],
        [x, 824, z + 32],
        [-1069, 818, z],
        [-1069, 779, z],
      ],
      3.8,
      52,
    )
    fixed.rod(brass, [-1069, 779, z], [-1069, 795, z], 7, 6)
    const marker = new T.Mesh(new T.SphereGeometry(9, 16, 12), new T.MeshBasicMaterial({ color: 0xffb43a }))
    parent.add(marker)
    return { marker, path }
  })
  fixed.finish()
  const radius = Math.hypot(15,72)
  const restAngle = Math.atan2(-72,15)
  return (t) => {
    const stroke = 0.5 - 0.5 * Math.cos(t * 2.9)
    // Intersect the pedal-pin arc with a 188 mm circle around the piston.
    // Both pivots and the fork stay connected without stretching the steel.
    rod.node.position.x = -10.5 * stroke
    pushrod.node.position.x = -985 + rod.node.position.x
    const dx = pushrod.node.position.x - pedal.node.position.x
    const distance = Math.hypot(dx,72)
    const angle = Math.atan2(-72, dx) +
      Math.acos((distance ** 2 + radius ** 2 - 188 ** 2) / (2 * distance * radius))
    pedal.node.rotation.z = angle - restAngle
    pushrod.node.rotation.z = Math.atan2(72 + radius * Math.sin(angle), radius * Math.cos(angle) - dx)
    spring.node.scale.x = 1 - (10.5 * stroke) / 32
    for (const { marker, path } of pulses) {
      marker.visible = stroke > 0.04
      path.getPointAt(((t * 2.9) / (2 * Math.PI)) % 1, marker.position)
    }
  }
}
