export const tier = (end) => Math.min(25, Math.max(1, Math.floor(end.spins / 10)))

export function fitResult() {
  const row = document.querySelector('.finalTurns')
  if (!row.clientWidth) return
  const [number, unit] = row.children
  number.style.fontSize = row.style.gap = ''
  const available = row.clientWidth - unit.getBoundingClientRect().width
  const width = number.getBoundingClientRect().width
  if (available >= width + 9) return
  row.style.gap = '4px'
  if (available < width + 4)
    number.style.fontSize =
      Math.floor((parseFloat(getComputedStyle(number).fontSize) * (available - 5)) / width) + 'px'
}

export function spinTrivia(lines, spins) {
  if (!Number.isInteger(spins) || spins < 5 || spins > 300) return ''
  if (!lines || typeof lines !== 'object' || Array.isArray(lines)) return ''
  const line = lines[spins]
  return typeof line === 'string' && line.trim() ? line : ''
}

export async function loadTrivia(lang) {
  try {
    const response = await fetch(new URL(`./trivia/${lang}.json`, import.meta.url))
    if (response.ok) return await response.json()
  } catch {
    // Optional copy. Never delay startup or fall back to another language.
  }
}
