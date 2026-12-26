import { BufferAttribute } from 'three'

const smooth = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Apply the same plan-view radii and rake to body, weatherstrips and lamps.
// This is baked into the static geometry once, before the meshes are batched.
export function shape(x, y, z) {
  return shapeInto(x, y, z, [])
}

function shapeInto(x, y, z, out) {
  const w = Math.abs(z),
    s = Math.sign(z)
  const bow = smooth(-x, 1.58, 2.14)
  const stern = smooth(x, 1.76, 2.16)
  const corner = smooth(w, 0.57, 0.904)
  const rearQuarter = smooth(x, 1.57, 2.19)
  const roll = smooth(x, 2.038, 2.197) * smooth(w, 0.778, 0.898)
  const chin = 1 - smooth(y, 0.24, 0.47)
  const shoulder = smooth(y, 0.83, 1.13)
  const heel = smooth(y, 1.06, 1.32)
  const high = smooth(y, 1.23, 1.57)
  const arch = smooth(w, 0.755, 0.92)
  const hood = bow * smooth(y, 0.985, 1.06)
  // The leading edge sits proud at the centre and climbs over the lights.
  const longitudinal =
    x +
    bow * (0.048 * corner + 0.016 * chin - 0.011 * (1 - corner)) -
    stern * (0.064 * corner + 0.021 * chin + 0.007 * heel) +
    rearQuarter * 0.04 * high -
    0.023 * roll
  // Chamfer towards the wheel and roll the lower edges under at both ends.
  const waist = smooth(w, 0.49, 0.94)
  // Widen the bumper shoulders around the ribbed inserts, blending into
  // the lamp seats above and the original wheel arch behind them.
  const cheek = smooth(-x, 1.76, 2.06) * smooth(w, 0.54, 0.8) *
    smooth(y, 0.305, 0.458) * (1 - smooth(y, 0.79, 0.962))
  const width =
    w + 0.029 * cheek -
    bow * waist * (0.015 + 0.031 * chin + 0.017 * shoulder) -
    stern * waist * (0.023 + 0.058 * chin + 0.023 * heel) -
    rearQuarter * 0.043 * high * waist -
    0.031 * roll +
    arch * 0.012 * smooth(y, 0.48, 0.87) * (1 - shoulder) -
    0.011 * smooth(w, 0.74, 0.85) * smooth(y, 1.03, 1.19) * (1 - high)
  // The lower edge of the wraparound lamp runs almost level across the
  // wheel shoulder and hatch. Settle the entire stamping, including its
  // lens seats, light sources and seals, then blend back into the D-pillars.
  const tailSet =
    smooth(x, 1.76, 2.118) * smooth(y, 0.742, 0.872) * (1 - smooth(y, 1.134, 1.531))
  const height =
    y +
    hood * (0.023 * smooth(w, 0.32, 0.75) - 0.008) +
    0.015 * corner * bow * smooth(y, 0.67, 0.98) +
    0.013 * stern * corner * smooth(y, 0.43, 0.91) +
    0.021 * stern * smooth(y, 0.33, 0.69) * (1 - heel) -
    tailSet * (0.027 + 0.018 * smooth(w, 0.29, 0.69))
  out[0] = longitudinal
  out[1] = height
  out[2] = s * width
  return out
}

const shade = (dx, dy) => Math.max(0, 1 - dx * dx - dy * dy) ** 2

export function finishSurface(geo, mat) {
  const pos = geo.getAttribute('position')
  const colors = mat.name === 'pearl-paint' ? new Uint8Array(3 * pos.count) : null
  const shaped = geo.userData.shaped
  const out = []
  const count = shaped && !colors ? 0 : pos.count
  for (let i = 0; i < count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    const w = Math.abs(z)
    // Every deformation is zero between the bumper tapers and inside
    // the wheel arches. Leave those interior vertices in place.
    if (!shaped && (x < -1.58 || x > 1.57 || w > 0.74)) {
      shapeInto(x, y, z, out)
      pos.setXYZ(i, out[0], out[1], out[2])
    }
    if (!colors) continue
    // Local shading under the liftgate lip, mirror mounts and door pulls.
    const lip = smooth(x, 2.14, 2.23) * (1 - smooth(w, 0.3, 0.65)) * shade(0, (y - 1.038) / 0.112)
    const handles =
      shade((x - 0.046) / 0.136, (y - 1.025) / 0.052) + shade((x - 1.01) / 0.133, (y - 1.107) / 0.05)
    const doors = smooth(w, 0.8, 0.865)
    const arm = shade((x + 0.664 + 0.38 * (y - 1.085)) / 0.108, (y - 1.084) / 0.134)
    const skirt = (1 - smooth(y, 0.42, 0.66)) * 0.13
    const intensity = Math.round(
      255 * Math.max(0.26, 1 - 0.49 * lip - doors * (0.36 * handles + 0.37 * arm) - skirt),
    )
    colors.fill(intensity, 3 * i, 3 * i + 3)
  }
  if (colors) geo.setAttribute('color', new BufferAttribute(colors, 3, true))
  // Fender sheets share their normals after joining in batchGroup.
  if (!geo.userData.fender) geo.computeVertexNormals()
}
