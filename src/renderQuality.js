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
export function renderProfile({ mobile, dpr = 1, memory, cores, maxTextureSize }, preset = 'Auto') {
  const constrained = memory <= 4 || cores <= 4 || maxTextureSize <= 4096
  const recommended = constrained ? 'Low' : mobile || memory <= 6 ? 'Medium' : 'High'
  const tier = presets.includes(preset) && preset !== 'Auto' ? preset : recommended
  const low = tier === 'Low'
  const medium = tier === 'Medium'
  const ceiling = Math.min(dpr || 1, mobile ? 1.5 : 2)
  return {
    tier,
    recommended,
    mobile,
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
    dpr: window.devicePixelRatio,
    memory: navigator.deviceMemory,
    cores: navigator.hardwareConcurrency,
    maxTextureSize,
  }, preset)
}

// Keep separate histories. A crowded highway should not reduce the resolution
// of a parked inspection. Never feed the idle timer or a tab resume into this.
export function resolution(profile) {
  let slow = 0, fast = 0, tenths = 10
  function size(width, height, elapsed, driving = false, orbit = false, adaptive = true) {
    const budget = driving ? Math.min(1900000, profile.pixels) : profile.pixels
    const max = Math.min(profile.ceiling, driving ? 1.5 : 2,
      Math.sqrt(budget / Math.max(1, width * height)))
    size.ceiling = max
    if (!adaptive) return max
    // An input burst can be shorter than a sustained performance sample.
    // Use the motion budget even on the first frame or after a pause.
    const limit = orbit ? Math.min(max, profile.orbitDpr,
      Math.sqrt(profile.orbitPixels / Math.max(1, width * height))) : max
    if (elapsed > 0) {
      slow = elapsed > 0.038 ? slow + 1 : Math.max(0, slow - 2)
      fast = elapsed < 0.022 ? fast + 1 : 0
      if (slow >= 18 || fast >= 150) {
        tenths = Math.max(6, Math.min(10, tenths + (slow >= 18 ? -2 : 1)))
        slow = fast = 0
      }
    } else {
      // An idle timer or a single input frame says nothing about GPU speed.
      slow = fast = 0
      if (!orbit) return max
    }
    return Math.min(limit, Math.max(orbit ? 0.75 : 0.8, tenths * limit / 10))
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
