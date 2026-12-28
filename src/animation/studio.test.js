import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { buildTour, createRigCache } from './studio.js'
import { duration, shots } from './timeline.js'

function setup(rigCache, profile = { ceiling: 1, pixels: 2e6 }, maxSamples = 4) {
  const hood = new T.Mesh(new T.BoxGeometry(1, 0.02, 1), new T.MeshBasicMaterial())
  hood.userData.panel = 'hood'
  hood.position.set(-1, 1, 0)
  const canvas = { clientWidth: 1280, clientHeight: 640 }
  // Three updates world transforms just before a real WebGL draw.
  const renderer = {
    domElement: canvas,
    capabilities: { maxSamples, maxTextureSize: 8192 },
    renderLists: { dispose() {} },
    glassDraws: 0,
    getRenderTarget() { return this.target ?? null },
    setRenderTarget(target) { this.target = target },
    setDrawingBufferSize(w, h, ratio) {
      canvas.width = Math.floor(w * ratio)
      canvas.height = Math.floor(h * ratio)
    },
    render(scene, camera) {
      scene.updateMatrixWorld(true)
      camera.updateMatrixWorld()
      assert.ok(camera.projectionMatrix.elements.every(Number.isFinite))
      if (this.target) {
        this.glass = scene
        this.glassTarget = this.target
        this.glassCamera = camera
        this.glassDraws++
      } else {
        this.main = scene
        this.camera = camera
      }
    },
  }
  const build = buildTour({
    renderer,
    rigCache,
    shadow: new T.Mesh(),
    profile,
    carParts: [hood],
    wheels: new T.Group(),
  })
  let step = build.next()
  while (!step.done) step = build.next()
  return { tour: step.value, canvas, renderer }
}

test('camera cuts project each visible part label into the studio on desktop and phones', () => {
  const { tour, canvas, renderer } = setup()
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
      [320, 208],
      [360, 380],
      [390, 484],
      [720, 219],
    ]) {
      Object.assign(canvas, { clientWidth: w, clientHeight: h })
      const width = w < 570 ? 105 : 128
      for (const [i, shot] of shots.entries()) {
        const time = (shot.start + (shots[i + 1]?.start ?? duration)) / 2
        tour.render(time, { yaw: 0, pitch: 0, zoom: 1 }, 0, markers)
        const backdrop = renderer.main.getObjectByName('Glass vehicle')
        assert.equal(backdrop.visible, shot.view !== 'car')
        if (shot.view !== 'car') {
          const mounted = renderer.glass.children.filter(m => m.visible && m.material.isMeshMatcapMaterial)
          assert.equal(mounted.length > 0, !!renderer.camera.view?.enabled, shot.title)
        }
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

test('glass shows installed parts, keeps the live mechanism separate and survives backward seeks', () => {
  const { renderer, tour, canvas } = setup()
  const home = { yaw: 0, pitch: 0, zoom: 1 }
  const render = (seconds, orbit = home) => {
    tour.render(seconds, orbit, 0)
    assert.equal(renderer.getRenderTarget(), null)
  }
  const glass = renderer.main.getObjectByName('Glass vehicle')
  const shell = renderer.main.getObjectByName('Exploded view')
  const engine = renderer.main.getObjectByName('Piston 2').getObjectByProperty('isMesh', true)
  const rear = renderer.main.getObjectByName('Rear rotor').getObjectByProperty('isMesh', true)
  const proxy = mesh => renderer.glass.getObjectByProperty('geometry', mesh.geometry)
  try {
    assert.ok(shell.visible && !glass.visible)
    render(10)
    render(11.5)
    assert.ok(glass.visible && !shell.visible)
    const piston = proxy(engine)
    const mounted = piston.matrixWorld.clone()
    const accent = piston.material
    assert.notEqual(accent, engine.material)
    assert.ok(accent.color.r > accent.color.b)
    assert.ok(proxy(rear).material.transparent && !proxy(rear).material.depthWrite)
    const panel = renderer.glass.getObjectByName('shell')
    assert.ok(panel.material.transparent && !panel.material.depthWrite)
    const installed = panel.matrixWorld.clone()
    render(16)
    assert.ok(!engine.matrixWorld.equals(mounted))
    assert.equal(renderer.glassDraws, 1)
    render(16, { ...home, zoom: 2.8 })
    assert.ok(glass.material.depthWrite)
    assert.equal(renderer.glassDraws, 1)
    render(16, { ...home, yaw: 30 })
    assert.equal(renderer.glassDraws, 2)
    canvas.clientWidth = 390
    render(16)
    assert.equal(renderer.glassDraws, 3)
    assert.ok(piston.matrixWorld.equals(mounted))
    render(90)
    assert.equal(proxy(rear).material, accent)
    assert.notEqual(piston.material, accent)
    render(125)
    const brake = renderer.glass.children.filter(m => m.material === accent)
    assert.equal(brake.length, 2)
    assert.ok(brake.every(m => m.matrixWorld.elements[12] < 0 && m.matrixWorld.elements[14] > 0))
    render(66)
    assert.equal(renderer.glassCamera, renderer.camera)
    assert.ok(!proxy(rear).visible && !piston.visible)
    assert.ok(panel.visible && panel.matrixWorld.equals(installed))
    render(44.5)
    assert.ok(piston.visible && !proxy(rear).visible)
    render(146)
    assert.ok(shell.visible && !glass.visible && !renderer.camera.view.enabled)
    render(12)
    assert.ok(piston.matrixWorld.equals(mounted) && panel.matrixWorld.equals(installed))
    assert.equal(piston.material, accent)
  } finally {
    tour.dispose()
  }
})

test('exiting the tour frees the glass pass without disposing the cached drivetrain', () => {
  const cache = createRigCache()
  const home = { yaw: 0, pitch: 0, zoom: 1 }
  const { renderer, tour } = setup(cache)
  let released = 0, freed = 0
  try {
    tour.render(51.6, home, 0)
    const motor = renderer.main.getObjectByName('MG2 rotor').getObjectByProperty('isMesh', true)
    const mounted = renderer.glass.getObjectByProperty('geometry', motor.geometry)
    const glass = renderer.main.getObjectByName('Glass vehicle')
    for (const item of [glass.geometry, glass.material, renderer.glassTarget, mounted.material])
      item.addEventListener('dispose', () => freed++)
    motor.geometry.addEventListener('dispose', () => released++)
    tour.dispose()
    tour.dispose()
    assert.equal(freed, 4)
    assert.equal(released, 0)
    const again = setup(cache)
    try {
      again.tour.render(57.5, home, 0)
      const restored = again.renderer.glass.getObjectByProperty('geometry', motor.geometry)
      assert.ok(restored.visible && restored.matrixWorld.equals(mounted.matrixWorld))
      assert.ok(!restored.material.depthWrite)
    } finally {
      again.tour.dispose()
    }
  } finally {
    tour.dispose()
    cache.dispose()
  }
  assert.equal(released, 1)
})

test('glass follows actual adaptive framebuffer size and clamps MSAA to hardware', () => {
  const home = { yaw: 0, pitch: 0, zoom: 1 }
  for (const [requested, supported, expected] of [[0,4,0],[2,4,2],[4,2,2],[4,0,0]]) {
    const { tour, renderer, canvas } = setup(undefined, { tier:'High', ceiling:3, pixels:8e6, glassSamples:requested }, supported)
    try {
      Object.assign(canvas,{clientWidth:440,clientHeight:956})
      tour.render(12,home,0)
      assert.equal(canvas.width,1320)
      assert.equal(renderer.glassTarget.samples,expected)
      assert.equal(renderer.glassTarget.width,1320)
      const before = renderer.glassTarget.width
      for(let i=0;i<36;i++) tour.render(12,home,.06)
      assert.ok(renderer.glassTarget.width < before)
    } finally { tour.dispose() }
  }
})
