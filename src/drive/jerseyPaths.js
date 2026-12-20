import { turns } from './tour.js'

// Distances are local to each scene. Break at driveways, side streets and
// changes of sidewalk height instead of sending walkers across live traffic.
export function jerseyPaths(area) {
  const paths = []
  function lane(kind, start, end, z, y, gap, direction, options) {
    paths.push({ start, end, z, y, gap, direction, kind, ...options })
  }
  const narrow = { single: true, noDogs: true }

  if (area === 'tunnel') {
    // Pass between the lampposts and the fuel-price pylons. Each forecourt
    // rises a little above the adjoining sidewalk, including its curb cuts.
    for (const side of [-1, 1]) {
      const z = (d) => (side < 0 ? -5.5 : 12.9) + side * d
      const stations = side < 0 ? [56, 129] : [76, 286]
      let from = side < 0 ? 18 : 8
      for (const at of stations) {
        lane('walk', from, at - 30, z(2.03), 0.104, 9, side)
        lane('walk', at - 29, at + 29, z(1.76), 0.165, 10, -side, narrow)
        // Customers at the shop and an attendant beside the nearest pump.
        lane('stand', at - 10, at + 8, z(22.7), 0.165, 6, side, narrow)
        lane('stand', at - 3, at + 3, z(4.83), 0.176, 5, -side, narrow)
        from = at + 30
      }
      if (side < 0) {
        lane('walk', from, 225, z(2.1), 0.104, 8, side)
        lane('walk', 233, 413, z(2.1), 0.104, 8, side)
        lane('stand', 242, 290, z(4.02), 0.059, 7, -side, narrow)
        lane('walk', 304, 406, z(4.49), 0.059, 13, -side)
      } else {
        lane('walk', from, 413, z(2.1), 0.104, 9, side)
        lane('walk', 115, 246, z(4.6), 0.059, 12, -side)
        lane('stand', 172, 194, z(6.7), 0.059, 5, side, narrow)
      }
    }
  } else if (area === 'waterfront') {
    // Two-way protected greenway and separate footpaths ahead of the
    // benches. Leave room in the center for pairs to pass in either direction.
    lane('bike', 4, 1156, -8.04, 0.181, 67, 1, narrow)
    lane('bike', 4, 1156, -9.39, 0.181, 79, -1, narrow)
    lane('walk', 3, 1157, -11.22, 0.168, 7.9, 1)
    lane('walk', 3, 1157, -12.9, 0.168, 9.1, -1)
    lane('walk', 3, 1157, 14.57, 0.168, 10, -1, narrow)
    lane('jog', 627, 1152, -50.75, 0.166, 27, 1, narrow)
    lane('walk', 628, 1152, -52.24, 0.166, 20, -1)
    // Ferry queues on the raised piers and visitors along the terminal.
    for (let pier = 422; pier <= 526; pier += 26)
      lane('stand', pier - 2.9, pier + 2.9, -19.5, 0.45, 2.95, -1, narrow)
    lane('walk', 780, 870, -19.52, 0.194, 8.6, 1)
    lane('stand', 797, 852, -21.33, 0.194, 6.4, -1, narrow)
  } else if (area === 'turns') {
    // The through street narrows into the local blocks. The right sidewalk
    // beside the two corners is lower than the storefront aprons.
    for (const [start, end] of [
      [5, 36],
      [64, 371],
      [469, 531],
      [629, 994],
    ]) {
      lane('walk', start, end, 14.65, 0.105, 9.4, -1)
      if (start < 321) lane('walk', start, Math.min(end, 321), -7.2, 0.105, 8, 1)
      if (end > 329 && start < 672)
        lane('walk', Math.max(start, 329), Math.min(end, 672), -7.1, 0.013, 7.7, 1)
      if (end > 680) lane('walk', 680, end, -7.2, 0.105, 9, 1)
    }
    for (const [start, end] of [
      [73, 306],
      [692, 982],
    ]) {
      lane('walk', start, end, -12.7, 0.105, 13, -1)
      lane('stand', start + 25, start + 59, 18.78, 0.105, 8, 1, narrow)
    }

    // Follow the rotated sidewalks of all four arms. A simple curb offset
    // from Pearl's curved trajectory would cut through the inside shops.
    for (const { at, direction, z } of turns) {
      const angle = (-direction * Math.PI) / 4
      const c = Math.cos(angle),
        s = Math.sin(angle)
      function arm(across, side, start, end, depth, kind, gap, dir) {
        const y = depth > 8 ? 0.092 : across ? 0.076 : 0.077
        const yaw = angle + (across ? (-direction * Math.PI) / 2 : Math.PI)
        const position = (station) => {
          const u = station - at
          const x = across ? side * depth : -u
          const d = across ? direction * u : side * depth
          return { x: -at + x * c + d * s, y, z: z + d * c - x * s, yaw }
        }
        lane(kind, at + start, at + end, side * depth, y, gap, dir, {
          single: true,
          noDogs: kind === 'stand',
          at: position,
        })
      }
      for (const side of [-1, 1]) {
        arm(false, side, -56, -13, 6.83, 'walk', 7.5, side)
        arm(false, side, 12, 78, 6.73, 'walk', 10.3, -side)
        arm(true, side, -76, -12, 6.87, 'walk', 9.7, side)
        arm(true, side, 13, 56, 6.92, 'walk', 7.3, -side)
        arm(false, side, 17, 23, 9.51, 'stand', 3.4, side)
        arm(true, side, 17, 23, 9.42, 'stand', 3.4, -side)
      }
    }
  }
  return paths
}
