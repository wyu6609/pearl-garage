// World metres, -X down the home straight. The course renderer and vehicle
// contact tests share the exact same obstacles and their ordering.
const fleet = [
  [4.92, 1.84, 1.445],
  [4.97, 1.86, 1.45],
  [4.695, 1.866, 1.685],
  [4.39, 1.825, 1.47],
]

export const lot = { x: -70, z: 22, pitch: 3.05, bays: 7, aisle: 7.8, depth: 5.6 }
export const lotCars = [
  [-1, 0, 3],
  [-1, 2, 0],
  [-1, 4, 2],
  [-1, 6, 1],
  [1, 0, 2],
  [1, 3, 3],
  [1, 5, 0],
  [1, 6, 1],
].map(([row, bay, model], i) => {
  const [length, width, height] = fleet[model]
  const x = lot.x + (bay - (lot.bays - 1) / 2) * lot.pitch
  const z = lot.z + (row * (lot.aisle + lot.depth)) / 2
  const yaw = ((i % 3 === 0 ? -row : row) * Math.PI) / 2
  return { x, z, yaw, length, width, height, model }
})

// The straight is shared with the practice street and slalom. It opens out
// before the first corner, then returns via a sweeping S and long east bend.
export const circuitPath = [
  [0, 0],
  [-20, 0],
  [-72, 0],
  [-88, 0],
  [-100, 1.6],
  [-111, 8],
  [-117, 18],
  [-118, 30],
  [-114, 42],
  [-103, 52],
  [-86, 55],
  [-67, 53],
  [-53, 56],
  [-34, 71],
  [-19, 73],
  [-5, 65],
  [6, 52],
  [26, 45],
  [36, 35],
  [37, 21],
  [32, 10],
  [22, 2.5],
  [11, 0],
]

// Short, broken runs of water barriers keep the outside of the driving
// line legible while leaving the rest of the grid freely accessible.
function wall(x, z, yaw, count) {
  return Array.from({ length: count }, (_, i) => {
    const d = (i - (count - 1) / 2) * 2.55
    return { x: x + Math.cos(yaw) * d, z: z - Math.sin(yaw) * d, yaw, length: 2.5, width: 0.6 }
  })
}
export const circuitBarriers = [
  ...wall(-125.6, 27, Math.PI / 2, 5),
  ...wall(-117, 6, 0.77, 3),
  ...wall(-108.2, 56.6, -0.59, 4),
  ...wall(-55, 47.6, -0.38, 3),
  ...wall(-22, 80, 0.07, 5),
  ...wall(41.8, 39.8, 0.87, 4),
  ...wall(36, 4.8, -0.75, 4),
]

// A precision lane with a ninety-degree entry, alternating offset gates
// and a narrowing exit. Pairs are also used for the painted route guide.
export const gates = [
  [-92, 15, 2, 0],
  [-95, 23, 1.94, 0],
  [-93, 31, 1.9, -0.55],
  [-87, 38, 1.9, -1.12],
  [-79, 40, 1.92, -Math.PI / 2],
  [-70, 37.35, 1.88, -Math.PI / 2],
  [-60, 40.35, 1.85, -Math.PI / 2],
  [-50, 37.2, 1.8, -Math.PI / 2],
  [-40, 40.35, 1.8, -Math.PI / 2],
  [-30, 38.2, 1.7, -Math.PI / 2],
  [-21, 38, 1.58, -Math.PI / 2],
  [-15, 38, 1.52, -Math.PI / 2],
]
export const circuitCones = gates.flatMap(([x, z, half, angle]) =>
  [-half, half].map((d) => ({
    x: x + d * Math.cos(angle),
    z: z + d * Math.sin(angle),
    radius: 0.206,
  })),
)
