// A durable handoff is a local receipt, never a server acknowledgement.
// Do not fall back to the ranking or single-start APIs on old deployments.
const prefix = 'head-spinner.pending.'
const slug = 'head_spinner'
const pending = new Map()
const official = location.origin === 'https://chameleonjp.com'
let busy,
  timer,
  counter,
  failures = 0

function restore() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue
      const id = key.slice(prefix.length)
      const startedAt = Number(localStorage.getItem(key))
      if (
        /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(id) &&
        Number.isSafeInteger(startedAt) &&
        startedAt > 0
      )
        pending.set(id, startedAt)
    }
  } catch {}
}

async function drain() {
  if (!official || busy || timer || !navigator.onLine) return
  busy = true
  try {
    const url = new URL('/chameleonjp_lab/play-start.js', location.origin)
    if (failures) url.searchParams.set('retry', String(failures))
    const { recordPlayStart } = (counter ??= await import(url.href))
    if (recordPlayStart?.batchOnlyProtocol !== 1) return
    for (const [id, startedAt] of pending) {
      const saved = await recordPlayStart.durable(slug, { id, startedAt, requireBatch: true })
      if (saved !== true) break
      pending.delete(id)
      try {
        localStorage.removeItem(prefix + id)
      } catch {}
    }
  } catch {
    // No module, blocked IndexedDB or paused intake. Keep original IDs.
  } finally {
    busy = false
    if (!pending.size) failures = 0
    else {
      const delay = Math.min(900000, 30000 * 2 ** Math.min(5, failures++))
      timer = setTimeout(() => {
        timer = null
        void drain()
      }, delay)
    }
  }
}

export function countStart(id, startedAt) {
  if (!official) return
  pending.set(id, startedAt)
  try {
    localStorage.setItem(prefix + id, String(startedAt))
  } catch {}
  void drain()
}

if (official) {
  const wake = () => {
    restore()
    void drain()
  }
  window.addEventListener('online', wake)
  window.addEventListener('pageshow', wake)
  wake()
}
