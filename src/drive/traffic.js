import * as T from 'three'
import { createCars } from './cars'

const paint = [
  0x446484, 0xa32930, 0x40515b, 0xdeddd8, 0xb1bcc0, 0x22578a, 0x38393d, 0x86877e, 0xf3eee7,
]
const rand = (n) => Math.floor(Math.random() * n)

// Keep a fixed-size pool. Every slot in a lane has the same base velocity,
// with bounded variation so no two cars can ever occupy the same space.
export function makeTraffic() {
  const group = new T.Group()
  const model = createCars()
  for (let i = 0; i < 4; i++) {
    for (let variant = 0; variant < 3; variant++) {
      const car = model(i, paint[(3 * i + variant * 2 + rand(2)) % paint.length])
      group.add(car)
    }
  }
  const shadow = new T.CanvasTexture(
    (() => {
      const paper = document.createElement('canvas')
      paper.width = 128
      paper.height = 64
      const c = paper.getContext('2d')
      c.filter = 'blur(5px)'
      c.fillStyle = 'rgba(8,12,19,.83)'
      c.fillRect(12, 12, 104, 40)
      return paper
    })(),
  )
  const underneath = new T.Mesh(
    new T.PlaneGeometry(5.95, 3.12),
    new T.MeshBasicMaterial({
      map: shadow,
      transparent: true,
      depthWrite: false,
    }),
  )
  underneath.rotation.x = -Math.PI / 2
  underneath.position.set(0.09, 0.012, -0.06)
  for (const car of group.children) car.add(underneath.clone())
  // Instances share material, geometry and textures. Wrap in the fog,
  // assigning a different body or paint without allocating new GPU buffers.
  const pool = [...group.children]
  function addSpare() {
    const original = pool[pool.length % 12]
    const car = new T.Group()
    car.name = original.name
    car.userData.radius = original.userData.radius
    original.children.forEach((child) => car.add(child.clone()))
    car.userData.wheels = car.children.slice(1, 3)
    car.visible = false
    group.add(car)
    pool.push(car)
  }
  for (const car of pool) car.visible = false
  let slots
  function update(drive, camera) {
    if (drive.spots !== slots) {
      // On repeat drives recycle the previous trip's fleet before assigning
      // the new lane slots. Never retain an old audio context or trip.
      for (const car of group.children) car.visible = false
      pool.splice(0, pool.length, ...group.children)
      slots = drive.spots
      while (pool.length < slots.length + 4) addSpare()
    }
    for (const spot of slots) {
      const { x, speed, wave, travel, wrap } = spot
      const z = spot.z - drive.offset + Math.sin(drive.elapsed * 0.57 + wave) * 0.072
      if (spot.lap !== wrap) {
        if (spot.car) {
          spot.car.visible = false
          pool.push(spot.car)
        }
        spot.car = pool.splice(rand(pool.length), 1)[0]
        spot.lap = wrap
        spot.car.rotation.y = speed < 0 ? Math.PI : 0
      }
      const car = spot.car
      car.position.set(x, 0, z)
      // Keep the lens clear on a manual orbit across the passing lane.
      car.visible =
        Math.abs(x) < 238 &&
        !(Math.abs(camera.position.z - z) < 1.65 && Math.abs(camera.position.x - x) < 3.6)
      if (!car.visible) continue
      const angle = ((speed < 0 ? -travel : travel) / car.userData.radius) % (Math.PI * 2)
      for (const wheel of car.userData.wheels) wheel.rotation.z = angle
    }
  }
  return { group, update }
}
