import * as T from 'three'
import { routeLength } from './route.js'

const { lerp } = T.MathUtils
const day = new T.Color(0xc0d6e1),
  overcast = new T.Color(0xacb9c4)
const night = new T.Color(0x172843),
  nightCloud = new T.Color(0x222d40)
const sunrise = new T.Color(0xffbb89),
  sunset = new T.Color(0xf1a17e)
const haze = new T.Color(0xc2cccf),
  nightMist = new T.Color(0x485668)
const warm = new T.Color(0xffad68),
  cool = new T.Color(0x82acff)
const lamp = new T.Color(0xffd79f)
const studioKey = new T.Color(0xfffcf8),
  studioRim = new T.Color(0xf7f9ff)

// Use the same palette for the street, Pearl and all three rear cameras.
// The sky shader needs the exact far fog colour at the horizon.
export function atmosphere(world, sky, poles) {
  const sunlight = new T.DirectionalLight()
  const hemisphere = new T.HemisphereLight(0xe2efff, 0x918679)
  const fog = new T.FogExp2()
  const tint = new T.Color()
  world.fog = fog
  world.add(sunlight, hemisphere)
  function update(conditions) {
    const { hour, night: dark, twilight, cloud, rain, mist, morning } = conditions
    const golden = twilight * (1 - cloud)
    const elevation = Math.max(0, Math.sin(((hour - 6) * Math.PI) / 12))
    sunlight.position.set(6 * Math.cos(((hour - 6) * Math.PI) / 12), 1.2 + 5 * elevation, 3)
    sunlight.intensity = lerp(2.05, 0.32, dark) * (1 - 0.76 * cloud)
    sunlight.color.setHex(0xfff2da).lerp(cool, dark).lerp(warm, golden)
    hemisphere.intensity = lerp(1.45, 0.21, dark) * (1 - 0.23 * rain)
    hemisphere.color.setHex(0xe2efff).lerp(cool, dark)
    hemisphere.groundColor.setHex(0x918679).lerp(cool, dark * 0.33)
    world.environmentIntensity = lerp(0.54, 0.065, dark) * (1 - 0.23 * cloud)
    fog.color.copy(day).lerp(overcast, cloud).lerp(tint.copy(night).lerp(nightCloud, cloud), dark)
    fog.color.lerp(morning ? sunrise : sunset, golden * 0.85)
    fog.color.multiplyScalar(1 - 0.28 * rain).lerp(tint.copy(haze).lerp(nightMist, dark), mist)
    fog.density = 0.0093 + 0.001 * cloud + 0.004 * rain + 0.018 * mist
    sky.userData.update(conditions, fog.color)
  }

  // Reuse Pearl's existing lights. Passing each street lamp warms the roof
  // and highlights. The studio pass always gets its exact original values.
  let lit = false
  function vehicle(scene, key, rim, ambient, fill, drive, reveal) {
    if (!lit && !reveal) return
    lit = reveal > 0
    const dark = reveal * Math.max(drive?.conditions.night ?? 0, 0.72 * (drive?.cover ?? 0))
    const cloud = reveal * (drive?.conditions.cloud ?? 0)
    const golden = reveal * (drive?.conditions.twilight ?? 0) * (1 - cloud)
    const tunnel = drive?.cover ?? 0
    let pool = 0
    if (dark && poles) {
      const distance = drive.distance % routeLength
      let gap = routeLength
      for (const pole of poles) {
        const dx = Math.abs(distance - pole)
        gap = Math.min(gap, dx, Math.abs(routeLength - dx))
      }
      pool = dark * Math.exp((-gap * gap) / 108)
    }
    if (tunnel) pool = tunnel * (0.54 + 0.34 * Math.cos((drive.distance * Math.PI) / 4.2))
    scene.environmentIntensity = lerp(0.81, 0.21, dark) * (1 - 0.19 * cloud)
    key.color.copy(studioKey).lerp(cool, dark).lerp(warm, golden).lerp(lamp, pool)
    rim.color.copy(studioRim).lerp(cool, dark * 0.9)
    key.intensity = lerp(0.89, 0.26, dark) * (1 - 0.53 * cloud) + 0.62 * pool
    rim.intensity = lerp(0.82, 0.4, dark) * (1 - 0.28 * cloud)
    ambient.intensity = lerp(0.51, 0.205, dark)
    fill.intensity *= 1 - 0.75 * dark - 0.06 * cloud
  }
  return { update, vehicle }
}
