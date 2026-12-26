import { read, persist } from './storage.js'

export const presets = ['Auto', 'Low', 'Medium', 'High']

export function graphicsSettings() {
  const saved = read('graphics', {})
  return {
    preset: presets.includes(saved.preset) ? saved.preset : 'Auto',
    adaptive: saved.adaptive !== false,
    stats: new URLSearchParams(location.search).get('debug') === '1',
  }
}

export function saveGraphics({ preset, adaptive }) {
  // Diagnostics are temporary. Keep the rendering preferences across visits.
  persist('graphics', { preset, adaptive })
}

// Device hints only set the initial ceiling. iOS exposes neither the GPU
// model nor a reliable memory figure, so use actual frame intervals too.
export function renderProfile({
  mobile, dpr = 1, memory, cores, maxTextureSize, iphone = false, shortSide = 0,
}, preset = 'Auto') {
  // A browser can limit the core count it exposes. On iPhone a small
  // count alone, with no RAM reading, isn't a reliable low-memory signal.
  const limitedMemory = memory > 0 && memory <= 4
  const limitedTexture = maxTextureSize > 0 && maxTextureSize <= 4096
  const limitedCores = cores > 0 && cores <= 4 && !(iphone && !memory)
  const densePhone = mobile && dpr >= 2.5 && maxTextureSize >= 8192 &&
    ((iphone && shortSide >= 390 && !memory) || (memory >= 8 && cores >= 6))
  const constrained = limitedMemory || limitedCores || limitedTexture
  const recommended = constrained ? 'Low' : densePhone ? 'High' : mobile || memory <= 6 ? 'Medium' : 'High'
  const tier = presets.includes(preset) && preset !== 'Auto' ? preset : recommended
  const low = tier === 'Low'
  const medium = tier === 'Medium'
  const ceiling = Math.min(dpr || 1, mobile ? 1.5 : 2)
  // Selecting High explicitly opts into a sharper Park canvas on capable
  // phones. Auto, Drive and inspection retain their original mobile caps.
  const sharpPark = preset === 'High' && densePhone && !constrained
  return {
    tier,
    recommended,
    mobile,
    parkDpr: sharpPark ? Math.min(dpr, 3) : null,
    ceiling: Math.min(ceiling, low || medium ? 1.5 : 2),
    antialias: !low && !(mobile && dpr > 1),
    pixels: low ? 850000 : medium ? 1500000 : 3600000,
    orbitDpr: low ? 0.9 : medium ? 1.2 : 2,
    orbitPixels: low ? 300000 : medium ? 750000 : 3600000,
    mirrorScale: low ? 0.5 : medium ? 0.75 : 1,
    particles: low ? 0.5 : medium ? 0.75 : 1,
  }
}

export function deviceProfile(preset, maxTextureSize) {
  const mobile = /Mobi|Android|iP(ad|hone|od)/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches)
  return renderProfile({
    mobile,
    iphone: /iPhone/i.test(navigator.userAgent),
    shortSide: Math.min(window.screen.width, window.screen.height),
    dpr: window.devicePixelRatio,
    memory: navigator.deviceMemory,
    cores: navigator.hardwareConcurrency,
    maxTextureSize,
  }, preset)
}

// Keep separate histories. A crowded highway should not reduce the resolution
// of a parked inspection. Never feed the idle timer or a tab resume into this.
export function resolution(profile, park = false) {
  let slow = 0, fast = 0, tenths = 10
  const highPhone = park && profile.mobile && profile.tier === 'High'
  const sharp = highPhone && profile.parkDpr
  function size(width, height, elapsed, driving = false, orbit = false, adaptive = true) {
    const area = Math.max(1, width * height)
    const budget = driving ? Math.min(1900000, profile.pixels) : sharp ? 2000000 : profile.pixels
    const ceiling = driving ? Math.min(profile.ceiling, 1.5) : sharp || profile.ceiling
    const max = Math.min(ceiling, Math.sqrt(budget / area))
    size.ceiling = max
    if (!adaptive) return max
    // An input burst can be shorter than a sustained performance sample.
    // Use the motion budget even on the first frame or after a pause.
    const limit = orbit && !highPhone ? Math.min(max, profile.orbitDpr,
      Math.sqrt(profile.orbitPixels / area)) : max
    if (elapsed > 0) {
      slow = elapsed > 0.038 ? slow + 1 : Math.max(0, slow - 2)
      fast = elapsed < (sharp ? 0.034 : 0.022) ? fast + 1 : 0
      if (slow >= 18 || fast >= 150) {
        tenths = Math.max(6, Math.min(10, tenths + (slow >= 18 ? -2 : 1)))
        slow = fast = 0
      }
    } else {
      // An idle timer or a single input frame says nothing about GPU speed.
      slow = fast = 0
      if (!orbit) return max
    }
    // Auto-spin can run indefinitely. Never let a High phone sit at the
    // Low motion resolution just because the camera hasn't come to rest.
    const floor = highPhone ? (sharp ? 2 : 1.5) : orbit ? 0.75 : 0.8
    return Math.min(limit, Math.max(floor, tenths * limit / 10))
  }
  return size
}

// Aggregate all passes, including mirrors and the road, once per displayed
// frame. No extra animation loop, state updates or DOM work in normal use.
export function renderStats(canvas, renderer, tier) {
  const tag = document.createElement('div')
  tag.dataset.renderStats = ''
  tag.setAttribute('aria-hidden', 'true')
  canvas.parentElement.appendChild(tag)
  let start = 0, count = 0, idle, previous = 0
  function display(rate) {
    const { render, memory } = renderer.info
    tag.textContent = rate + '\n' + tier + '  DPR ' + renderer.getPixelRatio().toFixed(2) +
      '  ' + render.calls + ' calls' + '\n' + render.triangles + ' triangles' +
      '\n' + memory.geometries + ' geometries  ' + memory.textures + ' textures'
  }
  return {
    begin() {
      renderer.info.autoReset = false
      renderer.info.reset()
    },
    end() {
      const now = performance.now()
      if (now - previous > 1200) start = count = 0
      previous = now
      if (start && now - start < 500) {
        count++
        return
      }
      const ms = (now - start) / (count + 1)
      display(start ? Math.round(1000 / ms) + ' FPS  ' + ms.toFixed(1) + ' ms/frame' : 'Measuring')
      count = 0
      start = now
      clearTimeout(idle)
      idle = setTimeout(() => {
        start = count = 0
        display('Idle')
      }, 1200)
    },
    dispose() {
      clearTimeout(idle)
      renderer.info.autoReset = true
      tag.remove()
    },
  }
}
