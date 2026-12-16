// Replace only after the game ID, endpoints and server-side deduplication are confirmed.
// top() must return participants (not plays), including every tie at the cutoff.
export const config = {
  lab: 'https://chameleonjp.com/chameleonjp_lab/',
  gameUrl: 'https://chameleonjp.com/head_spinner/',
  detail: null,
  api: null,
}
export function leaders(rows) {
  const sorted = rows.slice().sort((a, b) => b.score - a.score)
  let rank = 0
  return sorted
    .filter((r) => r.score >= (sorted[29]?.score ?? 0))
    .map(({ name, score }, i) => {
      if (!i || score !== sorted[i - 1].score) rank = i + 1
      return { rank, name, score }
    })
}
const valid = {
  bestTurns: (value) => Number.isSafeInteger(value) && value >= 0,
  bestPoints: (value) => Number.isSafeInteger(value) && value >= 0,
  volume: (value) => Number.isInteger(value) && value >= 0 && value <= 100,
  mute: (value) => typeof value === 'boolean',
  name: (value) => typeof value === 'string',
  language: (value) => typeof value === 'string',
}
function unavailable() {
  globalThis.dispatchEvent?.(new Event('storageunavailable'))
}
export function load(key, fallback) {
  let raw
  try {
    raw = localStorage.getItem('head-spinner.' + key)
  } catch {
    unavailable()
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
    return true
  } catch {
    unavailable()
    return false
  }
}
// Serialize the comparison and write across same-origin tabs, including ties.
export function updateBest(score, seen, done, key = 'bestPoints') {
  const commit = () => {
    const stored = load(key, null)
    const prior = Math.max(seen, stored ?? 0)
    const next = Math.max(prior, score)
    const updated = score > prior && stored !== null && save(key, next)
    done(next, updated)
  }
  if (navigator.locks)
    navigator.locks.request('head-spinner.' + key, commit).catch(() => {
      unavailable()
      done(Math.max(score, seen), false)
    })
  else commit()
}
function id() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  return Array.from(bytes,(n,i) => ([4,6,8,10].includes(i) ? '-' : '') + n.toString(16).padStart(2,'0')).join('')
}
export function begin(name, api = config.api, count) {
  const play = Object.freeze({ name: name.trim(), play_id: id() })
  count?.(play.play_id, Date.now())
  if (api)
    Promise.resolve()
      .then(() => api.start({ play_id: play.play_id }))
      .catch(() => {})
  let submission
  return (score) => {
    if (!api || !play.name) return null
    submission ??= Object.freeze({ ...play, score, submission_id: id() })
    return () => api.submit(submission)
  }
}

export function shareText(labels, result) {
  const message =
    result == null
      ? labels.hook
      : result.spins + ' ' + labels.spinUnit(result.spins) + ' · ' + result.score + ' ' + labels.pointUnit(result.score)
  return labels.title + '\n' + message
}
export function shareUrl(text, url) {
  return 'https://twitter.com/intent/tweet?' + new URLSearchParams({ text, url })
}
