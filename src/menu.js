import { config, begin, leaders, load, save, updateBest, shareText, shareUrl } from './services.js'
import { languages, locale } from './i18n.js'
const $ = (selector) => document.querySelector(selector)
const name = $('#name'),
  language = $('#language'),
  dialog = $('dialog'),
  status = $('#status'),
  board = $('#board')
window.addEventListener('storageunavailable', () => {
  $('#storageWarning').hidden = false
})
let best = load('best', 0),
  attempt,
  score,
  version = 0
export let labels
function localize() {
  labels = languages[language.value]
  document.documentElement.lang = language.value
  document.title = $('#title').textContent = labels.title
  document.querySelectorAll('[data-t]').forEach((el) => (el.textContent = labels[el.dataset.t]))
  name.placeholder = labels.name
  name.setAttribute('aria-label', labels.name)
  $('#mute').setAttribute('aria-label', labels.mute)
  $('#volume').setAttribute('aria-label', labels.volume)
  if (!config.api) {
    $('small[data-t="privacy"]').textContent = labels.anonymous
    document.querySelectorAll('.rank').forEach((el) => (el.hidden = true))
  }
  if (score != null) renderBest()
}
for (const [key, l] of Object.entries(languages)) language.add(new Option(l.language, key))
language.value = locale(load('language', ''), navigator.languages)
language.onchange = () => {
  save('language', language.value)
  localize()
}
localize()
name.value = load('name', '')
name.oninput = () => save('name', name.value)
function renderBest() {
  document.querySelectorAll('.best strong').forEach((el) => (el.textContent = best))
  if (score == null) return
  if (score < best) $('#record').hidden = true
  $('#delta').textContent =
    score < best
      ? '−' + (best - score) + ' ' + labels.unit
      : $('#record').hidden && $('#storageWarning').hidden
        ? labels.tie
        : ''
}
function refresh() {
  best = Math.max(best, load('best', 0))
  renderBest()
}
window.addEventListener('pageshow', refresh)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh()
})
window.addEventListener('storage', (e) => {
  if (e.key !== 'head-spinner.best' || e.newValue === null) return
  const value = Number(e.newValue)
  if (Number.isSafeInteger(value) && String(value) === e.newValue) best = Math.max(best, value)
  refresh()
  // Older engines without Web Locks can receive racing writes out of order.
  if (!navigator.locks && load('best', best) < best) save('best', best)
})
renderBest()
export function started() {
  attempt = begin(name.value)
}
export function reset() {
  version++
  attempt = null
  score = null
  board.replaceChildren()
  status.replaceChildren()
}
function action(parent, label, fn) {
  const button = document.createElement('button')
  button.textContent = label
  button.onclick = fn
  parent.append(button)
}
const active = new WeakMap()
function modal() {
  const content = $('dialog p')
  // The ranking and the share sheet reuse the same dialog.
  active.delete(content)
  content.replaceChildren()
  dialog.showModal()
  return content
}
async function ranking(target) {
  const request = {},
    current = version
  active.set(target, request)
  const stale = () => current !== version || active.get(target) !== request
  if (!config.api) {
    target.textContent = labels.offline
    return
  }
  target.textContent = labels.loading
  try {
    const rows = leaders(await config.api.top())
    if (stale()) return
    target.textContent = rows.length ? '' : labels.empty
    for (const row of rows) {
      const div = document.createElement('div')
      for (const value of [row.rank, row.name, row.score]) {
        const cell = document.createElement('bdi')
        cell.textContent = value
        div.append(cell)
      }
      target.append(div)
    }
  } catch {
    if (stale()) return
    target.textContent = labels.failed
    action(target, labels.reload, () => ranking(target))
  }
}
export function finished(end) {
  score = end.score
  const play = version
  $('#record').hidden = true
  $('#delta').textContent = ''
  updateBest(score, best, (value, updated) => {
    best = Math.max(value, best)
    if (play === version) $('#record').hidden = !updated || score < best
    renderBest()
  })
  const current = version,
    submit = attempt(score)
  if (!submit) return ranking(board)
  let busy = false
  async function send() {
    if (busy || current !== version) return
    busy = true
    status.textContent = labels.loading
    try {
      await submit()
      if (current !== version) return
      status.textContent = labels.sent
      ranking(board)
    } catch {
      if (current !== version) return
      busy = false
      status.textContent = labels.failed
      action(status, labels.retry, send)
    }
  }
  ranking(board)
  send()
}
for (const button of document.querySelectorAll('.rank'))
  button.onclick = () => {
    if (config.detail) location.assign(config.detail)
    else ranking(modal())
  }
for (const button of document.querySelectorAll('.lab'))
  button.onclick = () => location.assign(config.lab)
for (const button of document.querySelectorAll('.share'))
  button.onclick = () => {
    const text = shareText(labels, score)
    if (config.gameUrl) {
      const popup = window.open('about:blank', '_blank')
      if (popup) {
        popup.opener = null
        popup.location = shareUrl(text, config.gameUrl)
        return
      }
    }
    const content = modal(),
      field = document.createElement('textarea')
    field.setAttribute('aria-label', labels.copy + ' · X')
    content.append(labels.copy + ' · X')
    field.readOnly = true
    field.value = text + (config.gameUrl ? '\n' + config.gameUrl : '')
    content.append(field)
    field.focus()
    action(content, labels.copy, async (e) => {
      const button = e.currentTarget
      try {
        await navigator.clipboard.writeText(field.value)
        button.textContent = labels.copied
      } catch {
        field.focus()
        field.select()
      }
    })
  }
