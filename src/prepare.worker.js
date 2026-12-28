import { prepareMechanics } from './model/mechanics.js'

// Only final draw buffers cross the thread boundary. Attributes can share
// storage, and a buffer may appear only once in a transfer list.
function send(kind, value) {
  const buffers = new Set()
  function collect(item) {
    if (!item || typeof item !== 'object') return
    if (ArrayBuffer.isView(item)) buffers.add(item.buffer)
    else if (item instanceof ArrayBuffer) buffers.add(item)
    else for (const child of Object.values(item)) collect(child)
  }
  collect(value)
  self.postMessage({ kind, value }, [...buffers])
}

self.onmessage = async ({ data: { guard, full, animate } }) => {
  try {
    send('mechanics', prepareMechanics(guard, full))
    if (animate) {
      const { prepareMotion } = await import('./animation/prepareMotion.js')
      send('motion', prepareMotion())
    }
  } catch {
    // Keep any already delivered stage. Missing stages have local builders.
    self.postMessage({ kind: 'failed' })
  }
}
