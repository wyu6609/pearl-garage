export const tourNames = { en: 'English', cmn: '普通话', zh: '粤语', hi: 'हिन्दी', 'bn-BD': 'বাংলা' }
const tracks = Object.keys(tourNames)
// Both Chinese narrations use the same Simplified Chinese captions and labels.
export const captionLanguage = track => track === 'cmn' ? 'zh' : track
export function animationRoute(lang) {
  const track = tracks.find(id => id === lang || id.split('-')[0] === lang)
  return 'animation-' + (track ?? 'en')
}
export const animationLanguage = route => tracks.find(id => route === 'animation-' + id)
export const tourVideo = lang =>
  'https://github.com/wyu6609/pearl-garage/releases/download/pearl-tour-v1/Pearl-RAV4-' + lang + '.mp4'

// Canonical links use short language codes. Keep the full track ID for audio.
export const slugs = {
  overview: '',
  maintenance: 'service-log',
  health: 'health',
  recall: 'recall',
  exploded: 'explodedview',
  ...Object.fromEntries(tracks.map(id => [animationRoute(id), 'animation/' + id.split('-')[0]])),
}
// Also emit real Pages entries for the two aliases. readRoute normalizes them
// without adding another Back stop when someone follows a shared link.
export const pageRoutes = [
  ...Object.entries(slugs),
  [animationRoute('en'), 'animation'],
  [animationRoute('bn-BD'), 'animation/bn-BD'],
]
export function parseRoute({ pathname, hash }) {
  const path = pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '')
  const current = pageRoutes.find(([, slug]) => slug && path.endsWith('/' + slug))
  const base = current ? path.slice(0, -current[1].length) : path + '/'
  const legacy = hash?.slice(1)
  const alias = legacy && pageRoutes.find(([id, slug]) => legacy === id || legacy === slug)
  return { base, route: alias?.[0] ?? current?.[0] ?? 'overview' }
}

// Relative audio and photo requests must stay at the project root when the
// user opens a nested page directly or moves between tabs without a reload.
export const garageBase = typeof location === 'undefined' ? './' : parseRoute(location).base
export const routePath = (route, base = garageBase) =>
  base + (slugs[route] ? slugs[route] + '/' : '')
