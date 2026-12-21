// The garage stores sRGB bytes, never a Three.js linear color or a CSS expression.
export const ORIGINAL_PAINT = '#ebebea'

export const paints = [
  [ORIGINAL_PAINT, 'Blizzard Pearl'],
  ['#adb5bf', 'Silver Sky'],
  ['#505967', 'Graphite'],
  ['#17191e', 'Midnight Black'],
  ['#879d97', 'Lunar Rock'],
  ['#285244', 'Evergreen'],
  ['#bd162d', 'Ruby Red'],
  ['#ef6226', 'Solar Orange'],
  ['#e9ad36', 'Sunburst Gold'],
  ['#1765da', 'Electric Blue'],
  ['#1b325c', 'Blueprint'],
  ['#713f92', 'Amethyst'],
]

export function parsePaint(value) {
  if (typeof value !== 'string') return null
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim())
  return match ? '#' + match[1].toLowerCase() : null
}

export const normalizePaint = (value) => parsePaint(value) ?? ORIGINAL_PAINT

export function paintName(hex, fallback = 'Custom color') {
  return paints.find(([color]) => color === hex)?.[1] ?? fallback
}

export function paintRGB(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}

export function withChannel(hex, index, value) {
  const start = index * 2 + 1
  const channel = Math.max(0, Math.min(255, Math.round(value)))
  return hex.slice(0, start) + channel.toString(16).padStart(2, '0') + hex.slice(start + 2)
}

export function paintIsLight(hex) {
  const [r, g, b] = paintRGB(hex).map((byte) => {
    const s = byte / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179
}
