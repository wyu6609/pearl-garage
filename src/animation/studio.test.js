import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { buildTour } from './studio.js'
import { duration, shots } from './timeline.js'

test('camera cuts project each visible part label into the studio on desktop and phones', () => {
  const hood = new T.Mesh(new T.BoxGeometry(1, 0.02, 1), new T.MeshBasicMaterial())
  hood.userData.panel = 'hood'
  hood.position.set(-1, 1, 0)
  const canvas = { clientWidth: 1280, clientHeight: 640 }
  // Three updates world transforms just before a real WebGL draw.
  const renderer = {
    domElement: canvas,
    renderLists: { dispose() {} },
    setDrawingBufferSize(w, h) {
      canvas.width = w
      canvas.height = h
    },
    render(scene, camera) {
      scene.updateMatrixWorld(true)
      camera.updateMatrixWorld()
      assert.ok(camera.projectionMatrix.elements.every(Number.isFinite))
    },
  }
  const build = buildTour({
    renderer,
    shadow: new T.Mesh(),
    profile: { ceiling: 1, pixels: 2e6 },
    carParts: [hood],
    wheels: new T.Group(),
  })
  let step = build.next()
  while (!step.done) step = build.next()
  const tour = step.value
  const markers = {
    children: Array.from({ length: 3 }, () => ({
      style: {},
      firstElementChild: { style: {} },
      lastElementChild: { style: {} },
    })),
  }
  const xy = (node) => node.style.transform.slice(10, -3).split('px,').map(Number)
  try {
    for (const [w, h] of [
      [1280, 640],
      [1468, 787],
      [360, 380],
      [720, 219],
    ]) {
      Object.assign(canvas, { clientWidth: w, clientHeight: h })
      const width = w < 570 ? 105 : 128
      for (const [i, shot] of shots.entries()) {
        const time = (shot.start + (shots[i + 1]?.start ?? duration)) / 2
        tour.render(time, { yaw: 0, pitch: 0, zoom: 1 }, 0, markers)
        const visible = markers.children.filter((m) => !m.hidden)
        assert.ok(shot.view === 'car' ? !visible.length : visible.length >= 2, shot.title + ' ' + w)
        const boxes = []
        for (const tag of visible) {
          const [x, y] = xy(tag),
            [dx, dy] = xy(tag.lastElementChild)
          const left = x + dx,
            center = y + dy
          assert.ok(left >= 0 && left + width <= w && center > 14 && center < h - 14, shot.title)
          assert.ok(
            boxes.every(([l, c]) => Math.abs(l - left) >= width || Math.abs(c - center) >= 28),
            shot.title,
          )
          boxes.push([left, center])
        }
        if (shot.view === 'disc') assert.ok(xy(visible[1])[0] < xy(visible[0])[0])
      }
    }
  } finally {
    tour.dispose()
  }
})
