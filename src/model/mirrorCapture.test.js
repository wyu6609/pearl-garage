import test from 'node:test'
import assert from 'node:assert/strict'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { mirrorCenter, mirrorNormal, mirrorSpan, seatedEye } from './sightlines.js'
import { frameMirror, mirrorSize, mirrorTarget, mirrorWindow } from './mirrorCapture.js'

test('tight mirror cameras keep the original lane and the full visible glass', () => {
  const camera = new PerspectiveCamera(MathUtils.radToDeg(2 * Math.atan(mirrorSpan)), 2, 0.08, 600)
  camera.rotation.y = -Math.PI / 2
  camera.updateMatrixWorld()
  // Measured limits on the curved rims in the untrimmed camera image.
  for (const [side, left, right, bottom, top] of [
    [0, 0.407, 0.61, 0.451, 0.588],
    [1, 0.445, 0.819, 0.234, 0.647],
    [-1, 0.166, 0.549, 0.296, 0.59],
  ]) {
    const crop = mirrorWindow(side, true)
    assert.ok(crop.x < left && crop.x + crop.z > right)
    assert.ok(crop.y < bottom && crop.y + crop.w > top)
    const center = mirrorCenter(side)
      .sub(seatedEye)
      .normalize()
      .reflect(mirrorNormal(side).normalize())
    for (const ray of [center, new Vector3(10, -1, side * 3.66)]) {
      frameMirror(camera, mirrorWindow(side, false))
      const original = ray.clone().project(camera)
      frameMirror(camera, crop)
      const sample = ray.clone().project(camera)
      assert.ok(Math.abs((sample.x + 1) * crop.z + 2 * crop.x - 1 - original.x) < 1e-10)
      assert.ok(Math.abs((sample.y + 1) * crop.w + 2 * crop.y - 1 - original.y) < 1e-10)
    }
  }
})

test('mirror checks increase sampling density and release the larger buffer on return', () => {
  for (const side of [0, 1, -1]) {
    const base = mirrorSize(side, false, 390)
    const target = mirrorTarget(...base)
    const texture = target.texture
    assert.ok(texture.generateMipmaps)
    for (const width of [390, 1320]) {
      target.setSize(...mirrorSize(side, true, width))
      assert.ok(target.width > base[0] && target.height > base[1])
      assert.ok(target.width / mirrorWindow(side, true).z > 2.5 * (side ? 512 : 768))
      target.setSize(...base)
      assert.equal(target.texture, texture)
      assert.deepEqual([target.width, target.height], base)
    }
    target.dispose()
  }
})
