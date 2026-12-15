// Replace only after the game ID, endpoints and server-side deduplication are confirmed.
// top() must return participants (not plays), including every tie at the cutoff.
export const config = {
  lab: 'https://chameleonjp-lab.github.io/chameleonjp_lab/',
  gameUrl: null,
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
export function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem('head-spinner.' + key)) ?? fallback
  } catch {
    return fallback
  }
}
export function save(key, value) {
  try {
    localStorage.setItem('head-spinner.' + key, JSON.stringify(value))
  } catch {}
}
function id() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
export function begin(name, api = config.api) {
  const play = Object.freeze({ name: name.trim(), play_id: id() })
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
  return labels.title + '\n' + (result == null ? labels.hook : result + ' ' + labels.unit)
}
export function shareUrl(text, url) {
  return 'https://twitter.com/intent/tweet?' + new URLSearchParams({ text, url })
}
