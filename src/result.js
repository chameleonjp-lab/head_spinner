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
