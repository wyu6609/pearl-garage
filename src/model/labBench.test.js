import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { makeKit, batchParts } from './parts.js'
import { addSeats } from './seats.js'
import { raiseLabBench } from './labBench.js'

test('Lab raises the split rear bench, keeping both backrests upright and restoring the garage seat', () => {
  const kit = makeKit()
  addSeats(kit)
  for (const mesh of kit.body.children) mesh.userData.assembly ??= 'seats'
  batchParts(kit.body)
  const seats = kit.body.children
  const textured = seats.filter((m) => m.userData.assembly === 'foldedBackrest')
  const home = seats.map((m) => m.geometry)
  const bounds = () => textured.reduce((out, m) => out.expandByObject(m, true), new Box3())
  const folded = bounds()
  assert.ok(!folded.isEmpty() && folded.max.y < 0.91)
  for (let run = 0; run < 2; run++) {
    const lower = raiseLabBench(seats)
    const raised = bounds()
    assert.ok(raised.max.y > 1.01 && raised.getSize(new Vector3()).y > 0.25)
    const high = [false, false]
    for (const mesh of seats) {
      const p = mesh.geometry.attributes.position
      if (!mesh.geometry.userData.pieces) continue
      for (let i = 0; i < p.count; i++)
        if (p.getX(i) > 0.95 && p.getY(i) > 1.33 && Math.abs(p.getZ(i)) > 0.34)
          high[Number(p.getZ(i) > 0)] = true
    }
    assert.deepEqual(high, [true, true])
    lower()
    assert.ok(bounds().max.distanceTo(folded.max) < 1e-6)
    seats.forEach((m, i) => assert.equal(m.geometry, home[i]))
  }
})
