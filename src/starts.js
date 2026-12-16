// A durable handoff is a local receipt, never a server acknowledgement.
const prefix = 'head-spinner.pending.'
const pending = new Map()
const official = location.origin === 'https://chameleonjp.com'
const moduleUrl = '/chameleonjp_lab/play-start.js'
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i
let busy, timer, receiver, retryAt = 0, failures = 0, database

// Only failed localStorage writes use this journal. Delete after durable(), never on read.
async function journal(operation) {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('head-spinner-starts', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('pending', { keyPath:'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(Error('Journal blocked'))
  }).catch(error => {
    database = null
    throw error
  })
  const db = await database
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pending', 'readwrite')
    const request = operation(tx.objectStore('pending'))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}

function restore(id, at) {
  if (uuid.test(id) && Number.isSafeInteger(at) && at > 0 && !pending.has(id)) pending.set(id, at)
}

async function wake() {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(prefix)) restore(key.slice(prefix.length), Number(localStorage.getItem(key)))
  } catch {}
  try {
    for (const row of await journal(store => store.getAll())) restore(row.id, row.at)
  } catch {}
  void drain()
}

async function intake() {
  if (receiver) return receiver
  let url = moduleUrl
  if (failures) {
    // Revalidate old or paused code. One module identity per revision, not per attempt.
    const response = await fetch(url, { cache:'no-cache', redirect:'error', signal:AbortSignal.timeout(8000) })
    if (!response.ok) throw Error('Receiver unavailable')
    const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer())
    url += '?version=' + Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,'0')).join('')
  }
  const { recordPlayStart: fn } = await import(url)
  if (fn?.batchOnlyProtocol !== 1 || typeof fn.durable !== 'function' || !('spinnerSince' in fn)) return
  if (!Number.isSafeInteger(fn.spinnerSince) || fn.spinnerSince <= 0) return
  return receiver = fn
}

async function drain() {
  if (!official || busy || !pending.size || !navigator.onLine) return
  if (Date.now() < retryAt) {
    clearTimeout(timer)
    timer = setTimeout(drain, retryAt - Date.now())
    return
  }
  busy = true
  clearTimeout(timer)
  let progress = false, backlog = false
  try {
    const fn = await intake()
    if (!fn) return
    let attempts = 0
    for (const [id, startedAt] of [...pending]) {
      // Pre-listing history stays on disk, outside the current daily totals.
      if (startedAt < fn.spinnerSince) {
        pending.delete(id)
        continue
      }
      if (attempts++ >= 50) { backlog = true; break }
      if (startedAt > Date.now() + 60000 ||
          await fn.durable('head_spinner', {id, startedAt, requireBatch:true}) !== true) {
        pending.delete(id)
        pending.set(id, startedAt)
        continue
      }
      progress = true
      pending.delete(id)
      try {
        if (localStorage.getItem(prefix + id) === String(startedAt)) localStorage.removeItem(prefix + id)
      } catch {}
      try { await journal(store => store.delete(id)) } catch {}
    }
  } catch {
    // Transport or journal failure affects the whole queue. Recheck capability.
    receiver = null
    progress = false
  } finally {
    busy = false
    if (progress || !pending.size) failures = 0
    if (pending.size) {
      const delay = progress ? (backlog ? 1000 : 50) : Math.min(900000, 30000 * 2 ** Math.min(5, failures++))
      retryAt = Date.now() + delay
      timer = setTimeout(drain, delay)
    } else retryAt = 0
  }
}

export function countStart(id, startedAt) {
  if (!official || pending.has(id)) return
  try {
    const previous = localStorage.getItem(prefix + id)
    if (previous !== null) startedAt = Number(previous)
    else localStorage.setItem(prefix + id, String(startedAt))
  } catch {
    journal(store => store.put({ id, at:startedAt })).catch(() => {
      if (pending.has(id)) dispatchEvent(new Event('storageunavailable'))
    })
  }
  restore(id, startedAt)
  void drain()
}

if (official) {
  for (const event of ['online','pageshow']) window.addEventListener(event, wake)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void wake() })
  void wake()
}
