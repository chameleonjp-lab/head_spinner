import { countStart } from './starts.js'
import { config, begin, leaders, load, save, updateBest, shareText, shareUrl } from './services.js'
import { fitResult, loadTrivia, spinTrivia } from './result.js'
import { scoreCard } from './card.js'
import { languages, locale } from './i18n.js'
const $ = (selector) => document.querySelector(selector)
const name = $('#name'),
  language = $('#language'),
  dialog = $('dialog'),
  status = $('#status'),
  board = $('#board'),
  portrait = $('#portrait'),
  trivia = $('#trivia')
window.addEventListener('storageunavailable', () => {
  $('#storageWarning').hidden = false
})
let bestTurns = load('bestTurns', 0)
let best = load('bestPoints', 0),
  attempt,
  result,
  image,
  imageUrl,
  lines,
  presentation,
  version = 0
export let labels
function localize() {
  labels = languages[language.value]
  lines = loadTrivia(language.value)
  document.documentElement.lang = language.value
  document.title = $('#title').textContent = labels.title
  document.querySelectorAll('[data-t]').forEach((el) => (el.textContent = labels[el.dataset.t]))
  language.setAttribute('aria-label', labels.selector)
  name.placeholder = labels.name
  name.setAttribute('aria-label', labels.name)
  $('#mute').setAttribute('aria-label', labels.mute)
  $('#volume').setAttribute('aria-label', labels.volume)
  if (!config.api) {
    $('small[data-t="privacy"]').textContent = labels.notice
    document.querySelectorAll('.rank').forEach((el) => (el.hidden = true))
  }
  renderBest()
  if (result) {
    $('.finalTurns span').textContent = labels.spinUnit(result.spins)
    $('.finalScore span').textContent = labels.pointUnit(result.score)
    fitResult()
    present(result)
  }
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
  document.querySelectorAll('.bestTurns').forEach((el) => (el.textContent = bestTurns))
  document.querySelectorAll('.best strong').forEach((el) => (el.textContent = best))
  document
    .querySelectorAll('.best [data-t="unit"]')
    .forEach((el) => (el.textContent = labels.spinUnit(bestTurns)))
  document
    .querySelectorAll('.best [data-t="pts"]')
    .forEach((el) => (el.textContent = labels.pointUnit(best)))
  if (result && result.spins < bestTurns) $('#turnRecord').hidden = true
  if (result && result.score < best) $('#record').hidden = true
}
function refresh() {
  bestTurns = Math.max(bestTurns, load('bestTurns', 0))
  best = Math.max(best, load('bestPoints', 0))
  renderBest()
}
window.addEventListener('pageshow', refresh)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh()
})
window.addEventListener('storage', (e) => {
  if (e.key === 'head-spinner.bestTurns') {
    const value = Number(e.newValue)
    if (Number.isSafeInteger(value) && String(value) === e.newValue)
      bestTurns = Math.max(bestTurns, value)
    refresh()
    if (!navigator.locks && load('bestTurns', bestTurns) < bestTurns) save('bestTurns', bestTurns)
  }
  if (e.key !== 'head-spinner.bestPoints' || e.newValue === null) return
  const value = Number(e.newValue)
  if (Number.isSafeInteger(value) && String(value) === e.newValue) best = Math.max(best, value)
  refresh()
  // Older engines without Web Locks can receive racing writes out of order.
  if (!navigator.locks && load('bestPoints', best) < best) save('bestPoints', best)
})
renderBest()
export function started() {
  attempt = begin(name.value, config.api, countStart)
}
export function reset() {
  version++
  attempt = null
  result = null
  clearPresentation()
  board.replaceChildren()
  status.replaceChildren()
}
function clearPresentation() {
  presentation = image = null
  trivia.hidden = portrait.hidden = true
  trivia.textContent = ''
  portrait.width = portrait.height = 0
  if (imageUrl) URL.revokeObjectURL(imageUrl)
  imageUrl = null
  if (dialog.querySelector('img')) {
    dialog.close()
    $('dialog p').replaceChildren()
  }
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
  result = end
  const { score } = end
  const play = version
  $('#record').hidden = $('#turnRecord').hidden = true
  present(end)
  updateBest(
    end.spins,
    bestTurns,
    (value, updated) => {
      bestTurns = Math.max(bestTurns, value)
      if (play === version && result === end)
        $('#turnRecord').hidden = !updated || end.spins < bestTurns
      renderBest()
    },
    'bestTurns',
  )
  updateBest(score, best, (value, updated) => {
    best = Math.max(value, best)
    if (play === version && result === end) $('#record').hidden = !updated || score < best
    renderBest()
  })
  const current = version,
    submit = attempt(score)
  if (!config.api) return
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
// Encode before the tap so iOS still has user activation when share() runs.
const resultShare = $('#result .share')
function present(end) {
  clearPresentation()
  const play = version
  const lang = language.value
  const current = () =>
    presentation === current && play === version && result === end && language.value === lang
  presentation = current
  lines.then((data) => {
    if (!current()) return
    const text = spinTrivia(data, end.spins)
    trivia.textContent = text
    trivia.hidden = !text
  })
  prepareCard(end, current)
}

async function prepareCard(end, current) {
  resultShare.disabled = true
  try {
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
    if (!current()) return
    const blob = await scoreCard(end, labels, config.gameUrl, (dancer, level) => {
      if (!current()) return
      portrait.width = dancer.width
      portrait.height = dancer.height
      portrait.getContext('2d').drawImage(dancer, 0, 0)
      portrait.dataset.pose = level
      portrait.classList.toggle('inverted', level >= 16)
      portrait.hidden = false
    })
    if (!blob || !current()) return
    imageUrl = URL.createObjectURL(blob)
    image = new File([blob], 'head-spinner-' + end.score + '.png', { type: 'image/png' })
  } catch {
    // Text and the game link still work if PNG encoding is unavailable.
  } finally {
    if (current()) resultShare.disabled = false
  }
}

function shareOptions(text) {
  const content = modal()
  if (result && imageUrl) {
    const preview = document.createElement('img')
    preview.src = imageUrl
    preview.alt = text
    const save = document.createElement('a')
    save.download = image?.name ?? 'head-spinner.png'
    save.href = imageUrl
    save.textContent = labels.saveImage
    content.append(preview, save)
  }
  if (config.gameUrl) {
    const x = document.createElement('a')
    x.href = shareUrl(text, config.gameUrl)
    x.target = '_blank'
    x.rel = 'noopener noreferrer'
    x.textContent = labels.share
    content.append(x)
  }
  const field = document.createElement('textarea')
  field.setAttribute('aria-label', labels.copy + ' · X')
  field.readOnly = true
  field.value = text + (config.gameUrl ? '\n' + config.gameUrl : '')
  content.append(field)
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

$('#home .share').onclick = () => {
  const text = shareText(labels, null)
  const popup = config.gameUrl && window.open('about:blank', '_blank')
  if (!popup) return shareOptions(text)
  popup.opener = null
  popup.location = shareUrl(text, config.gameUrl)
}

resultShare.onclick = async () => {
  const text = shareText(labels, result)
  const current = presentation
  try {
    if (image && navigator.share && navigator.canShare?.({ files: [image] })) {
      const data = { files: [image], text: text + '\n' + config.gameUrl }
      await navigator.share(navigator.canShare(data) ? data : { files: [image] })
      return
    }
  } catch (error) {
    if (error.name === 'AbortError') return
  }
  if (current?.()) shareOptions(text)
}
