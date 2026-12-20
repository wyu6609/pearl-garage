import * as T from 'three'
import { hardware } from './interchange.js'
import {
  bridgeAt,
  narrowsAt,
  narrowsEnd,
  downtownAt,
  harborEnd,
  harborStart,
  libertyAt,
} from './route.js'
import { makeBrooklynBridge } from './brooklyn.js'
import { makeLiberty } from './liberty.js'
import { makeDowntown } from './downtown.js'

// The harbor sits ten metres below the deck. Its ripples stay anchored to
// the shore when seen from a moving camera, including in the rear mirrors.
function harborWater(length) {
  const map = new T.DataTexture(new Uint8Array(256 * 256), 256, 256, T.RedFormat)
  let seed = 938
  for (let i = 0; i < map.image.data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    map.image.data[i] = seed >>> 24
  }
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const mat = new T.MeshBasicMaterial({ map, toneMapped: false })
  const tide = { value: 0 }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.tide = tide
    shader.fragmentShader =
      'uniform float tide;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec2 sea = vMapUv * vec2(27., 9.);
        float a = texture2D(map, sea + vec2(tide * .017, .0)).r;
        float b = texture2D(map, 0.41 * sea.yx + vec2(-tide * .008, a * .011)).r;
        float glitter = smoothstep(.685,.93,a*.65+b*.35);
        diffuseColor.rgb *= .6 + .7*a + .35*b + 2.7 * glitter;
      `,
      )
  }
  const water = new T.Mesh(new T.PlaneGeometry(length, 890), mat)
  water.rotation.x = -Math.PI / 2
  water.position.set(-length / 2, -10, 0)
  return { water, tide }
}

// A commuter ferry with a wheelhouse, two passenger decks and foamy wake.
function ferry() {
  const { box, quad, build } = hardware()
  for (const side of [-1, 1]) {
    quad([11, 0, 0], [8, 0, side * 3], [9, 1.6, side * 3.4], [12.6, 1.6, 0], 0xd15b20)
    quad([11, 0, 0], [9, 1.6, side * 3.4], [-27, 0, side * 6], [-35, 0, side * 5.6], 0x98bdc5)
    for (let i = 0; i < 8; i++) box(i * 2 - 7, 2.6, side * 2.73, 1.68, 0.93, 0.06, 0x253d47)
  }
  box(0, 0.74, 0, 18, 1.54, 6.6, 0xc95318)
  box(-0.2, 2.44, 0, 16.8, 1.91, 5.42, 0xf2efde)
  box(-0.2, 3.56, 0, 17.1, 0.27, 6.2, 0xf8f5f0)
  box(4.2, 4.17, 0, 5.5, 1.24, 4.8, 0x345162)
  box(4.2, 4.9, 0, 6, 0.29, 5.3, 0xfff9e1)
  box(3.8, 6.24, 0, 0.15, 2.8, 0.15, 0xf7f6f2)
  return build()
}

export function makeWaterfront() {
  const group = new T.Group()
  group.name = 'New York Harbor'
  const span = narrowsEnd - harborStart
  const eastStart = bridgeAt - 365 - harborStart
  const eastSpan = harborEnd - (bridgeAt - 365)
  const east = harborWater(eastSpan)
  east.water.position.x -= eastStart
  const { water, tide } = harborWater(span)
  const bridge = makeBrooklynBridge()
  const island = makeLiberty()
  const downtown = makeDowntown()
  const boat = ferry()
  const shore = hardware()
  for (const x of [0, -span, -eastStart, -eastStart - eastSpan]) {
    shore.box(x, -5, 0, 3, 9.85, 840, 0x786e65)
    shore.box(x, -0.43, 0, 3.35, 0.77, 840, 0x9d9b93)
  }
  // The approach viaduct carries the same lane markings as the bridge.
  const run = narrowsAt - harborStart
  shore.box(-run / 2, -0.82, 5.5, run, 1.6, 28.45, 0x878787)
  for (let i = 20; i < run; i += 45) {
    shore.box(-i, -2.02, 5.5, 3.65, 1.2, 27, 0x969390)
    for (const z of [-4.3, 15.1]) shore.box(-i, -6, z, 3, 8, 2.8, 0x777572)
  }
  // Both riverbanks have a second layer of distant apartment blocks.
  for (const [from, len] of [
    [0, span],
    [eastStart, eastSpan],
  ])
    for (const side of [-1, 1]) {
      const z = side * 236
      shore.box(-from - len / 2, -7.5, z, len, 7, 109, 0x838384)
      for (let i = 0; i < Math.floor(len / 26); i++) {
        const h = 10 + 48 * Math.sin(i * 0.41 + side) ** 6
        const x = -from - 17 - i * 26
        const bank = z + Math.sin(i * 3.63) * 31
        shore.box(x, h / 2 - 4, bank, 21, h, 29, [0x9b8d83, 0x7890a0, 0xafaaa3, 0x957063][i % 4])
        shore.box(x, h - 2.8, bank, 10, 2.6, 13, 0x858584)
        for (let y = 1; y < h - 5; y += 3.4)
          shore.box(x, y, bank - 14.6 * side, 18, 1.3, 0.12, 0x425b69)
      }
    }
  const banks = shore.build()
  bridge.position.x = harborStart - bridgeAt
  island.position.set(harborStart - libertyAt, -10, 68)
  downtown.group.position.x = harborStart - downtownAt
  group.add(bridge, island, water, east.water, banks, boat, downtown.group)
  const seaDay = new T.Color(0x456e80)
  const seaDark = new T.Color(0x172e42)
  const nightTint = new T.Color(0x4a6379)
  function update(metres, offset, conditions, time) {
    const s = metres - harborStart
    group.visible =
      (s > -570 && s < span + 570) || (s > eastStart - 570 && metres < downtownAt + 850)
    if (!group.visible) return
    group.position.set(s, 0, -offset)
    island.visible = Math.abs(metres - libertyAt) < 560
    bridge.visible = Math.abs(metres - bridgeAt) < 930
    downtown.group.visible = metres > downtownAt - 870
    if (downtown.group.visible) downtown.update(conditions)
    water.visible = boat.visible = s < span + 555
    east.water.visible = s > eastStart - 555 && s < eastStart + eastSpan + 555
    const { night, cloud } = conditions
    water.material.color
      .copy(seaDay)
      .lerp(seaDark, night)
      .multiplyScalar(1 - cloud * 0.27)
    banks.material.color.setHex(0xffffff).lerp(nightTint, night)
    boat.material.color.copy(banks.material.color)
    boat.position.set(-395 + 272 * Math.sin(time * 0.021), -9.97, 135)
    boat.rotation.y = Math.PI * (1 - T.MathUtils.smoothstep(Math.cos(time * 0.021), -0.12, 0.12))
    east.water.material.color.copy(water.material.color)
    east.tide.value = tide.value = time
  }
  return { group, update }
}
