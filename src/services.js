export const config = {
  lab: 'https://chameleonjp.com/chameleonjp_lab/',
  gameUrl: 'https://chameleonjp.com/head_spinner/',
}
const valid = {
  bestTurns: (value) => Number.isSafeInteger(value) && value >= 0,
  bestPoints: (value) => Number.isSafeInteger(value) && value >= 0,
  volume: (value) => Number.isInteger(value) && value >= 0 && value <= 100,
  mute: (value) => typeof value === 'boolean',
  language: (value) => typeof value === 'string',
}
function storageStatus(key, available) {
  const type = available ? 'storageavailable' : 'storageunavailable'
  globalThis.dispatchEvent?.(new CustomEvent(type, { detail: key }))
}
export function load(key, fallback) {
  let raw
  try {
    raw = localStorage.getItem('head-spinner.' + key)
  } catch {
    storageStatus(key, false)
    return fallback
  }
  // A null fallback for best distinguishes blocked reads from absent/invalid data.
  const empty = key === 'bestPoints' || key === 'bestTurns' ? 0 : fallback
  if (raw === null) return empty
  try {
    const value = JSON.parse(raw)
    return valid[key](value) ? value : empty
  } catch {
    return empty
  }
}
export function save(key, value) {
  try {
    localStorage.setItem('head-spinner.' + key, JSON.stringify(value))
    storageStatus(key, true)
    return true
  } catch {
    storageStatus(key, false)
    return false
  }
}
// A successful read alone does not resolve a previously failed write.
export function storedBest(key, target) {
  const stored = load(key, null)
  if (stored !== null && stored >= target) storageStatus(key, true)
  return stored
}
// Serialize the comparison and write across same-origin tabs, including ties.
export function updateBest(score, seen, done, key = 'bestPoints') {
  const commit = () => {
    const target = Math.max(seen, score)
    const stored = storedBest(key, target)
    // Repair a missed best even on a lower round, without awarding a new record.
    const written = stored !== null && target > stored && save(key, target)
    done(Math.max(target, stored ?? 0), written && score > seen)
  }
  if (navigator.locks)
    navigator.locks.request('head-spinner.' + key, commit).catch(() => {
      storageStatus(key, false)
      done(Math.max(score, seen), false)
    })
  else commit()
}
export function id() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  return Array.from(bytes,(n,i) => ([4,6,8,10].includes(i) ? '-' : '') + n.toString(16).padStart(2,'0')).join('')
}
export function shareText(labels, result) {
  const message =
    result == null
      ? labels.hook
      : result.spins + ' ' + labels.spinUnit(result.spins) + ' · ' + result.score + ' ' + labels.pointUnit(result.score)
  return labels.title + '\n' + message + '\n#ヘッドスピナー'
}
export function shareUrl(text, url) {
  return 'https://twitter.com/intent/tweet?' + new URLSearchParams({ text, url })
}
