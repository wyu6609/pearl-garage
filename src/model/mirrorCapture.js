import { LinearFilter, LinearMipmapLinearFilter, Vector4, WebGLRenderTarget } from 'three'

// Fractions of the original rear camera image, measured from bottom left.
// Leave a border around the reflected rays at the curved edges of the glass.
// Only the seated driving camera has a fixed eye relative to all three panes.
const full = new Vector4(0, 0, 1, 1)
const cabin = {
  0: new Vector4(0.38, 0.42, 0.26, 0.2),
  1: new Vector4(0.41, 0.225, 0.54, 0.47),
  '-1': new Vector4(0.035, 0.265, 0.54, 0.375),
}

export function mirrorWindow(side, seated) {
  return seated ? cabin[side] : full
}

export function frameMirror(camera, crop) {
  // The road and body cameras share this projection. Three measures the
  // view offset from the top, while the shader samples from the bottom.
  const { x, y, z: width, w: height } = crop
  camera.setViewOffset(2, 1, 2 * x, 1 - y - height, 2 * width, height)
}

export function mirrorTarget(width, height) {
  // Filter oblique edges and fine details when a mirror is small in frame.
  return new WebGLRenderTarget(width, height, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    anisotropy: 4,
  })
}

const normal = [
  [512, 208],
  [416, 272],
]
const compact = [
  [768, 320],
  [704, 448],
]
const detailed = [
  [1280, 512],
  [960, 640],
]

export function mirrorSize(side, close, viewportWidth) {
  const sizes = close ? (viewportWidth < 680 ? compact : detailed) : normal
  return sizes[Math.abs(side)]
}
