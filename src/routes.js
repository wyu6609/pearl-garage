// A single list for the navigation and the static GitHub Pages entries.
export const slugs = {
  overview: '',
  maintenance: 'service-log',
  health: 'health',
  recall: 'recall',
  exploded: 'explodedview',
}
const entries = Object.entries(slugs)
export function parseRoute({ pathname, hash }) {
  const path = pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '')
  const leaf = path.slice(path.lastIndexOf('/') + 1)
  const current = entries.find(([, slug]) => slug && slug === leaf)
  const base = current ? path.slice(0, -leaf.length) : path + '/'
  const legacy = hash?.slice(1)
  const alias = legacy && entries.find(([id, slug]) => legacy === id || legacy === slug)
  return { base, route: alias?.[0] ?? current?.[0] ?? 'overview' }
}

// Relative audio and photo requests must stay at the project root when the
// user opens a nested page directly or moves between tabs without a reload.
export const garageBase = typeof location === 'undefined' ? './' : parseRoute(location).base
export const routePath = (route, base = garageBase) =>
  base + (slugs[route] ? slugs[route] + '/' : '')
