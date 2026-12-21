import { MathUtils } from 'three'

// A front door is one glass batch. Trim only the moving pane, leaving the
// little triangular light, seals and divider in place. Work on the lab copy
// so the original geometry and any impact morphs can be restored intact.
function regulator(mesh) {
  const original = mesh.geometry
  const pieces = original.userData.pieces
  const pane = pieces.findIndex((p) => p.assembly === 'doorPane')
  const first = pane ? pieces[pane - 1].end : 0
  const end = pieces[pane].end
  const source = original.attributes.position
  const glass = original.clone()
  const out = glass.attributes.position
  mesh.geometry = glass

  // At each longitudinal station follow the curved glass run down to the
  // beltline. The slant of the upper edge is preserved as it disappears.
  const stations = new Map()
  for (let i = first; i < end; i++) {
    const x = source.getX(i)
    if (!stations.has(x)) stations.set(x, new Map())
    const track = stations.get(x)
    const y = source.getY(i)
    if (!track.has(y)) track.set(y, { y, z: source.getZ(i), indices: [] })
    track.get(y).indices.push(i)
  }
  const runs = Array.from(stations.values(), (track) =>
    Array.from(track.values()).sort((a, b) => a.y - b.y),
  )
  const travel = Math.max(...runs.map((run) => run.at(-1).y - run[0].y))
  let previous = 0
  return {
    set(open) {
      if (open === previous) return
      previous = open
      // The fixed triangle is batched first. Drop hidden triangles from
      // the draw entirely so a later crush cannot pull them above the trim.
      if (open === 1) return glass.setDrawRange(0, first)
      glass.setDrawRange(0, source.count)
      for (const run of runs) {
        const top = Math.max(run[0].y, run.at(-1).y - travel * open)
        let edge = run[0].z
        for (let i = 1; i < run.length; i++) {
          const row = run[i]
          const prev = run[i - 1]
          if (prev.y <= top && row.y > top)
            edge = MathUtils.lerp(prev.z, row.z, (top - prev.y) / (row.y - prev.y))
          for (const j of row.indices) {
            out.setY(j, Math.min(row.y, top))
            out.setZ(j, row.y > top ? edge : row.z)
          }
        }
      }
      out.needsUpdate = true
    },
    dispose() {
      mesh.geometry = original
      glass.dispose()
    },
  }
}

export function prepareLabWindows(parts, test) {
  if (test.program || test.phase === 'ready') return
  const front = []
  const removed = []
  const cameraSide = test.side > 0 ? 'Right' : 'Left'
  for (const part of parts) {
    const { panel } = part.userData
    if (!/^(front|rear)(Left|Right)$/.test(panel)) continue
    part.traverse((mesh) => {
      if (mesh.material?.name !== 'side-glass') return
      if (test.side) {
        // Opposite door glazing is uninstalled for the high-speed cameras.
        // Only the struck side should contribute any flying safety glass.
        if (panel.endsWith(cameraSide) && mesh.visible) {
          removed.push(mesh)
          mesh.visible = false
        }
      } else if (panel.startsWith('front')) front.push(regulator(mesh))
    })
  }
  return {
    update(frame, reduced) {
      const open = reduced ? 1 : MathUtils.smoothstep(frame.elapsed, 0.13, 1.48)
      for (const window of front) window.set(open)
    },
    dispose() {
      for (const window of front) window.dispose()
      for (const mesh of removed) mesh.visible = true
    },
  }
}
