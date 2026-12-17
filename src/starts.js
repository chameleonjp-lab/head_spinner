// A durable handoff is a local receipt, never a server acknowledgement.
const prefix = 'head-spinner.pending.'
const pending = new Map()
const refused = new Set()
const versions = new Map()
const official = location.origin === 'https://chameleonjp.com'
const moduleUrl = '/chameleonjp_lab/play-start.js'
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i
let busy, timer, receiver, retryAt = 0, failures = 0, database
let generation = 0, checkedAt = 0, previousSince = 0, imports = 0

// import() and durable() cannot be cancelled. Late settlements must never
// publish a receiver or clear a receipt after this deadline.
async function bounded(task, controller) {
  let timeout
  try {
    return await Promise.race([task, new Promise((_, reject) => {
      timeout = setTimeout(() => {
        reject(Error('Start handoff timed out'))
        controller?.abort()
      }, 8000)
    })])
  } finally { clearTimeout(timeout) }
}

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

async function restorePending() {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(prefix)) restore(key.slice(prefix.length), Number(localStorage.getItem(key)))
  } catch {}
  try {
    for (const row of await bounded(journal(store => store.getAll()))) restore(row.id, row.at)
  } catch {}
}

async function wake() {
  // Invalidate synchronously, including when there is no work at wake time.
  generation++
  receiver = null
  await restorePending()
  void drain()
}

function current(epoch) {
  const age = Date.now() - checkedAt
  return epoch === generation && age >= 0 && age < 3600000
}

// A version query alone does not prove that the second request returned
// the bytes we just checked. Populate the module map with SRI before import.
async function verifiedModule(url, digest) {
  const script = document.createElement('script')
  if (!('integrity' in script)) throw Error('Cannot verify receiver')
  script.type = 'module'
  script.src = url
  script.integrity = 'sha256-' + btoa(String.fromCharCode(...new Uint8Array(digest)))
  try {
    await bounded(new Promise((resolve, reject) => {
      script.onload = resolve
      script.onerror = () => reject(Error('Receiver verification failed'))
      document.head.append(script)
    }))
  } finally { script.remove() }
  return bounded(import(url))
}

async function intake(epoch) {
  if (receiver && current(epoch)) return receiver
  receiver = null
  checkedAt = Date.now()
  const controller = new AbortController()
  const response = await bounded(fetch(moduleUrl, {
    cache:'no-store', redirect:'error', signal:controller.signal,
  }), controller)
  const age = Number(response.headers.get('age'))
  if (response.status !== 200 || !Number.isSafeInteger(age) || age < 0 || age >= 3600)
    throw Error('Receiver unavailable')
  checkedAt -= age * 1000
  const bytes = await bounded(response.arrayBuffer(), controller)
  const digest = await bounded(crypto.subtle.digest('SHA-256', bytes))
  if (!current(epoch)) return
  const hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,'0')).join('')
  // Keep relative Lab imports intact. Reuse each revision across wakes.
  // A stuck/failed import may be cached by the browser, so allow spare
  // identities, with a hard per-document limit even for changing responses.
  let version = versions.get(hash)
  if (!version) {
    if (imports >= 16) return
    version = { attempts:0 }
    versions.set(hash, version)
  }
  if (!version.load || (version.failed && version.attempts < 3 && imports < 16)) {
    const suffix = version.attempts ? '&retry=' + version.attempts : ''
    version.attempts++
    imports++
    version.load = verifiedModule(moduleUrl + '?version=' + hash + suffix, digest)
  }
  let fn
  try {
    fn = (await version.load).recordPlayStart
    version.failed = false
  } catch (error) {
    version.failed = true
    throw error
  }
  if (typeof fn !== 'function' || fn.batchOnlyProtocol !== 1 || typeof fn.durable !== 'function') return
  if (!Number.isSafeInteger(fn.spinnerSince) || fn.spinnerSince <= 0) return
  return fn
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
  const epoch = generation
  let backlog = false, failed = false
  try {
    const fn = await intake(epoch)
    if (!fn || !current(epoch)) return
    receiver = fn
    if (fn.spinnerSince < previousSince) await restorePending()
    previousSince = fn.spinnerSince
    let attempts = 0
    for (const [id, startedAt] of pending) {
      if (!current(epoch) || !navigator.onLine) return
      if (refused.has(id)) continue
      // Pre-listing history stays on disk, outside the current daily totals.
      if (startedAt < fn.spinnerSince) {
        pending.delete(id)
        continue
      }
      if (attempts++ >= 50) { backlog = true; break }
      const accepted = startedAt <= Date.now() + 60000 &&
        await bounded(fn.durable('head_spinner', {id, startedAt, requireBatch:true}))
      if (!current(epoch)) return
      if (accepted !== true) {
        refused.add(id)
        continue
      }
      failures = 0
      pending.delete(id)
      try {
        if (localStorage.getItem(prefix + id) === String(startedAt)) localStorage.removeItem(prefix + id)
      } catch {}
      try {
        await bounded(journal(store => {
          const row = store.get(id)
          row.onsuccess = () => { if (row.result?.at === startedAt) store.delete(id) }
          return row
        }))
      } catch {}
    }
  } catch {
    // Transport or journal failure affects the whole queue. Recheck capability.
    receiver = null
    failed = true
  } finally {
    busy = false
    // Bound each slice even if the whole first slice returned false. Wait
    // for backoff only after giving the rest of this queue a chance.
    if (!backlog) refused.clear()
    if (!pending.size) {
      retryAt = failures = 0
    } else if (!failed && !current(epoch)) {
      void drain()
    } else {
      const delay = backlog ? 1000 : Math.min(900000, 30000 * 2 ** Math.min(5, failures++))
      retryAt = Date.now() + delay
      timer = setTimeout(drain, delay)
    }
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
