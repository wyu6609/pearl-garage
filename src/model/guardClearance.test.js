import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Ray, Triangle, Vector3 } from 'three'
import { makeBullGuard } from './bullGuard.js'
import { addNose, front } from './nose.js'
import { batchParts, makeKit } from './parts.js'
import { makeSportAero } from './sportAero.js'

// A bracket can pierce a slat with both ends outside it. Test edges in
// both directions against the shaped triangles, including the lower return.
const ray = new Ray(), hit = new Vector3()
function crosses({ a, b, c }, face) {
  function edge(p, q) {
    ray.origin.copy(p)
    ray.direction.subVectors(q, p)
    return ray.intersectTriangle(face.a, face.b, face.c, false, hit) &&
      hit.distanceToSquared(p) <= ray.direction.lengthSq()
  }
  return edge(a, b) || edge(b, c) || edge(c, a)
}

function triangles(mesh, visit) {
  const { index, attributes } = mesh.geometry
  const p = attributes.position
  const point = (v, i) => v.fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld)
  const tri = new Triangle(), bounds = new Box3()
  for (let i = 0; i < (index?.count ?? p.count); i += 3) {
    point(tri.a, i)
    point(tri.b, i + 1)
    point(tri.c, i + 2)
    bounds.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
    visit(tri, bounds)
  }
}

function obstacles(meshes) {
  const faces = []
  for (const mesh of meshes) {
    triangles(mesh, (face, box) => {
      if (box.min.x < -1.8 && box.min.y < 0.71)
        faces.push({ face: face.clone(), box: box.clone(), name: mesh.name || 'front bumper' })
    })
  }
  return faces
}

function checkClearance(mesh, faces, progress) {
  const bounds = new Box3().setFromObject(mesh)
  const nearby = faces.filter(f => bounds.intersectsBox(f.box))
  if (!nearby.length) return
  const limit = nearby.reduce((x, f) => Math.min(x, f.box.min.x), Infinity)
  triangles(mesh, (face, box) => {
    if (box.max.x < limit) return
    for (const other of nearby) {
      if (!box.intersectsBox(other.box)) continue
      if (crosses(face, other.face) || crosses(other.face, face))
        assert.fail(`${mesh.name} crosses ${other.name} at progress ${progress} near ${hit.toArray()}`)
    }
  })
}

function guardMeshes(root) {
  const meshes = []
  root.updateMatrixWorld(true)
  root.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.name === 'LED spill') return
    for (let part = mesh; part; part = part.parent)
      if (part.userData.tool || part.name === 'Guard service tools') return
    meshes.push(mesh)
  })
  return meshes
}

test('guard installation clears the lower grille, chin, plate and floor throughout the approach', t => {
  const kit = makeKit()
  kit.front = front
  kit.side = () => 0.91
  addNose(kit)
  // Match the assembled floor backing and the outer bounds of the plate frame.
  kit.box(kit.m.black, [0, 0.313, 0], [4.14, 0.136, 1.074], 0.04)
  kit.box(kit.m.black, [-2.289, 0.508, 0], [0.024, 0.172, 0.328], 0.006)
  const faces = obstacles(batchParts(kit.body).children)
  const guard = makeBullGuard()
  t.after(guard.dispose)
  const before = new Map()
  for (let i = 0; i <= 100; i++) {
    const progress = i / 100
    guard.update(progress, true)
    for (const mesh of guardMeshes(guard.root)) {
      if (before.get(mesh)?.equals(mesh.matrixWorld)) continue
      checkClearance(mesh, faces, progress)
      before.set(mesh, mesh.matrixWorld.clone())
    }
  }
  assert.ok(before.size > 0)
})

test('the moving guard clears the installed Sport splitter, winglets and stays', t => {
  const guard = makeBullGuard(), aero = makeSportAero()
  t.after(() => { guard.dispose(); aero.dispose() })
  for (let i = 0; i <= 100; i++) {
    const progress = i / 100
    guard.update(progress, true)
    aero.update(1, progress)
    aero.root.updateMatrixWorld(true)
    const panels = aero.root.children.filter(m => m.visible && m.userData.sportPart?.section === 'sportFront')
    const faces = obstacles(panels)
    for (const mesh of guardMeshes(guard.root)) checkClearance(mesh, faces, progress)
  }
})
