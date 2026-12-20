import * as T from 'three'
import { createCars } from './cars'

const paint = [
  0x446484, 0xa32930, 0x40515b, 0xdeddd8, 0xb1bcc0, 0x22578a, 0x38393d, 0x86877e, 0xf3eee7,
]
const rand = (n) => Math.floor(Math.random() * n)
const circuit = 540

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
  const spots = []
  const passingLanes = []
  function lane(z, count, speed, start) {
    const first = spots.length
    for (let i = 0; i < count; i++) {
      const gap = circuit / count
      spots.push({
        z,
        speed,
        origin: start + gap * i + (Math.random() - 0.5) * 0.42 * gap,
        wave: Math.random() * 6.28,
      })
    }
    // Keep references to the live slots. The pace cars in Pearl's own
    // lane never pass the listener and don't need a sound source.
    passingLanes.push(spots.slice(first))
  }
  // Parallel flow starts with an overtaking car just behind the driver.
  lane(3.66, 6, 27 + Math.random() * 2, 36)
  lane(9, 9, -24, -63)
  lane(12.66, 7, -21, -15)
  // The car ahead and the one following pace Pearl as she accelerates.
  for (const x of [-174, -99, -52, 43, 122, 206])
    spots.push({ z: 0, speed: 0, origin: x, wave: Math.random() * 6.28 })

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
  while (pool.length < spots.length + 4) {
    const original = pool[pool.length % 12]
    const car = new T.Group()
    car.name = original.name
    car.userData.radius = original.userData.radius
    original.children.forEach((child) => car.add(child.clone()))
    car.userData.wheels = car.children.slice(1, 3)
    group.add(car)
    pool.push(car)
  }
  for (const car of pool) car.visible = false
  function update(distance, time, camera) {
    for (const spot of spots) {
      const { z, speed, origin, wave } = spot
      // Match the pace cars' variation to Pearl's distance so they cannot
      // roll backwards as she pulls away from rest.
      const clock = speed ? time : distance / 22.352
      const variation = Math.sin(clock * 0.27 + wave) * (speed ? 2 : 9)
      const travel = (speed ? speed * time : distance) - variation
      const raw = origin + distance - travel
      const lap = Math.floor((raw + circuit / 2) / circuit)
      const x = raw - lap * circuit
      if (spot.lap !== lap) {
        if (spot.car) {
          spot.car.visible = false
          pool.push(spot.car)
        }
        spot.car = pool.splice(rand(pool.length), 1)[0]
        spot.lap = lap
        spot.car.rotation.y = speed < 0 ? Math.PI : 0
      }
      const car = spot.car
      car.position.set(x, 0, z + Math.sin(clock * 0.57 + wave) * 0.072)
      // Keep the lens clear on a manual orbit across the passing lane.
      car.visible =
        Math.abs(x) < 238 &&
        !(Math.abs(camera.position.z - z) < 1.65 && Math.abs(camera.position.x - x) < 3.6)
      if (!car.visible) continue
      const angle = ((speed < 0 ? -travel : travel) / car.userData.radius) % (Math.PI * 2)
      for (const wheel of car.userData.wheels) wheel.rotation.z = angle
    }
  }
  return { group, update, passingLanes }
}
