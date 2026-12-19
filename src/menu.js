import { countStart } from './starts.js'
import { config, id, load, save, storedBest, updateBest, shareText, shareUrl } from './services.js'
import { fitResult, loadTrivia, spinTrivia } from './result.js'
import { scoreCard } from './card.js'
import { languages, locale } from './i18n.js'
const $ = (selector) => document.querySelector(selector)
const language = $('#language'),
  dialog = $('dialog'),
  portrait = $('#portrait'),
  trivia = $('#trivia')
// Unkeyed failures (e.g. start collection) cannot be resolved by saving a best.
const warnings = new Set()
window.addEventListener('storageunavailable', ({ detail }) => {
  warnings.add(detail)
  $('#storageWarning').hidden = false
})
window.addEventListener('storageavailable', ({ detail }) => {
  if (warnings.delete(detail) && !warnings.size) $('#storageWarning').hidden = true
})
const records = new WeakMap()
let bestTurns = load('bestTurns', 0)
let best = load('bestPoints', 0),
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
  language.setAttribute('aria-label', labels.selector === 'Language' ? 'Language' : `Language（${labels.selector}）`)
  $('#mute').setAttribute('aria-label', labels.mute)
  $('#volume').setAttribute('aria-label', labels.volume)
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
function renderBest() {
  document.querySelectorAll('.bestTurns').forEach((el) => (el.textContent = bestTurns))
  document.querySelectorAll('.best strong').forEach((el) => (el.textContent = best))
  document
    .querySelectorAll('.best [data-t="unit"]')
    .forEach((el) => (el.textContent = labels.spinUnit(bestTurns)))
  document
    .querySelectorAll('.best [data-t="pts"]')
    .forEach((el) => (el.textContent = labels.pointUnit(best)))
  const record = records.get(result)
  $('#turnRecord').hidden = !record?.turns || result.spins < bestTurns
  $('#record').hidden = !record?.points || result.score < best
}
function refresh(event) {
  const turns = storedBest('bestTurns', bestTurns)
  const points = storedBest('bestPoints', best)
  bestTurns = Math.max(bestTurns, turns ?? 0)
  best = Math.max(best, points ?? 0)
  // Without Web Locks, repair out-of-order writes only after a successful read.
  if (!navigator.locks) {
    if (event?.key === 'head-spinner.bestTurns' && turns !== null && turns < bestTurns)
      save('bestTurns', bestTurns)
    if (event?.key === 'head-spinner.bestPoints' && points !== null && points < best)
      save('bestPoints', best)
  }
  renderBest()
}
window.addEventListener('pageshow', refresh)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh()
})
window.addEventListener('storage', (e) => {
  if (e.newValue === null || !['head-spinner.bestTurns', 'head-spinner.bestPoints'].includes(e.key))
    return
  const value = Number(e.newValue)
  if (Number.isSafeInteger(value) && String(value) === e.newValue) {
    if (e.key === 'head-spinner.bestTurns') bestTurns = Math.max(bestTurns, value)
    else best = Math.max(best, value)
  }
  refresh(e)
})
renderBest()
export function started() {
  countStart(id(), Date.now())
  const lang = language.value
  const play = version
  // Only the latest play may retry, even if the language changed away and back.
  const retry = lines.then(data => {
    if (data || lines !== retry || play !== version) return data
    return loadTrivia(lang)
  })
  lines = retry
}
export function reset() {
  version++
  result = null
  $('#record').hidden = $('#turnRecord').hidden = true
  clearPresentation()
}
function clearPresentation() {
  manualFor = presentation = image = null
  trivia.hidden = portrait.hidden = true
  trivia.textContent = ''
  portrait.width = portrait.height = 0
  if (imageUrl) URL.revokeObjectURL(imageUrl)
  imageUrl = null
  if (dialog.open) {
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
function modal() {
  const content = $('dialog p')
  content.replaceChildren()
  dialog.showModal()
  return content
}
// On pagehide a confirmed timeout can be saved before the result is shown.
// Keep the outcome with this exact end object, even if locks settle later.
export function preserve(end) {
  if (records.has(end)) return
  const record = { turns: false, points: false }
  records.set(end, record)
  const previousTurns = bestTurns, previousPoints = best
  bestTurns = Math.max(bestTurns, end.spins)
  best = Math.max(best, end.score)
  updateBest(
    end.spins,
    previousTurns,
    (value, updated) => {
      bestTurns = Math.max(bestTurns, value)
      record.turns = updated
      renderBest()
    },
    'bestTurns',
  )
  updateBest(end.score, previousPoints, (value, updated) => {
    best = Math.max(value, best)
    record.points = updated
    renderBest()
  })
}
export function finished(end) {
  if (result === end) return
  preserve(end)
  result = end
  renderBest()
  present(end)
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
    if (current()) {
      resultShare.textContent = image ? labels.imageShare : labels.share
      resultShare.disabled = false
    }
  }
}

// A cancelled sheet and a device with no matching target can both report
// AbortError. Never open anything on cancellation. Offer saving on the next tap.
let manualFor
function shareOptions(text, retryFile = false) {
  const content = modal()
  if (result && !imageUrl) action(content, labels.rebuild, () => present(result))
  if (result && imageUrl) {
    const preview = document.createElement('img')
    preview.src = imageUrl
    preview.alt = text
    const save = document.createElement('a')
    save.download = image?.name ?? 'head-spinner.png'
    save.href = imageUrl
    save.textContent = labels.saveImage
    content.append(preview, save)
    if (retryFile) {
      const current = presentation
      action(content, labels.imageShare, async e => {
        if (!current?.() || !image) return
        const button = e.currentTarget
        button.disabled = true
        try {
          await navigator.share({ files: [image] })
          if (current() && dialog.open) dialog.close()
        } catch {
          // Leave download, link and copy available after an unsuccessful retry.
        } finally {
          button.disabled = false
        }
      })
    }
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
  let popup
  try {
    popup = config.gameUrl && window.open('about:blank', '_blank')
    if (popup && !popup.closed && popup !== window) {
      popup.opener = null
      popup.location = shareUrl(text, config.gameUrl)
      return
    }
  } catch {
    // Embedded browsers can refuse either opening or navigating a new tab.
    try { if (popup && popup !== window) popup.close() } catch {}
  }
  shareOptions(text)
}

resultShare.onclick = async () => {
  const text = shareText(labels, result)
  const current = presentation
  if (!current?.() || dialog.open) return
  let supported = false
  try {
    supported = !!(image && navigator.share && navigator.canShare?.({ files: [image] }))
    if (supported && manualFor !== current) {
      const data = { files: [image], text: text + '\n' + config.gameUrl }
      let payload = { files: [image] }
      try { if (navigator.canShare(data)) payload = data } catch {}
      manualFor = current
      await navigator.share(payload)
      if (current()) manualFor = null
      return
    }
  } catch (error) {
    if (error?.name === 'AbortError') return
  }
  if (current()) shareOptions(text, supported)
}
