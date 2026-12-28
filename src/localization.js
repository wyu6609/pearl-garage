import { captionLanguage, tourNames } from './routes.js'
import { overviewStrings } from './overviewStrings.js'
import { recordStrings } from './recordStrings.js'
import { viewerStrings } from './viewerStrings.js'
import { garageStrings } from './garageStrings.js'

// Keep track IDs separate from display locales. Mandarin and Cantonese share
// written labels, but must never collapse into the same audio choice.
const locales = { en: 'en-US', zh: 'zh-Hans', hi: 'hi-IN', 'bn-BD': 'bn-BD' }
const columns = ['zh', 'hi', 'bn-BD']
const strings = { ...overviewStrings, ...recordStrings, ...viewerStrings, ...garageStrings }

export function validLanguage(id) {
  return typeof id === 'string' && Object.hasOwn(tourNames, id) ? id : 'en'
}

export function localization(language) {
  const track = validLanguage(language)
  const code = captionLanguage(track)
  const column = columns.indexOf(code)
  function t(key, values) {
    if (typeof key !== 'string') return key
    const label = column >= 0 && Object.hasOwn(strings, key) ? strings[key][column] : key
    return values ? label.replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match) : label
  }
  return { track, locale: locales[code], t }
}
