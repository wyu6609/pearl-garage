const keys = {
  language: 'pearl-language-v1',
  odo: 'pearl-odo-v1',
  custom: 'pearl-records-v1',
  hybrid: 'pearl-hybrid-power-v1',
  plate: 'pearl-plate-v1',
  builds: 'pearl-builds-v1',
  graphics: 'pearl-graphics-v1',
}

export function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(keys[key])) ?? fallback
  } catch {
    return fallback
  }
}

export function persist(key, value) {
  try {
    localStorage.setItem(keys[key], JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
