// La Réjouissance, opening pickup and rising D / F# / A sequence.
// Pitches in concert MIDI numbers, lengths in sixteenths.
const phrase = (n) => [
  [n, 2],
  [n, 2],
  [n, 2],
  [n, 2],
  [n, 1],
  [n + (n === 78 ? 1 : 2), 1],
  [n + (n === 78 ? 3 : 4), 1],
  [n + (n === 78 ? 1 : 2), 1],
  [n, 2],
  [n, 1],
  [n + (n === 78 ? 1 : 2), 1],
]
const theme = [[69, 2], ...phrase(74), ...phrase(78), [81, 2], [81, 2], [81, 2], [81, 2]]
const colors = [
  [1, 0.06, 0.13], // pipe
  [1, 0.35, 0.19, 0.09], // horn
  [1, 0.18, 0.38, 0.06, 0.12], // reed
  [1, 0.54, 0.27, 0.19, 0.11, 0.08], // trumpet
  [1, 0.3, 0.2, 0.14, 0.1, 0.08, 0.06], // strings
]

export function fanfare(tier) {
  const group = Math.floor((tier - 1) / 5),
    variation = (tier - 1) % 5
  const melody = theme.slice(0, [5, 11, 17, 21, 25][group])
  const parts = []
  const note = (at, key, duration, kind, level) => parts.push({ at, key, duration, kind, level })
  let beat = 0
  for (const [key, d] of melody) {
    note(beat, key, d * 0.83, group, 1)
    if (group >= 1 && beat % 4 === 2) note(beat, beat % 8 === 2 ? 50 : 57, 3, 1, 0.66)
    if (group >= 2) note(beat, key - 12, d * 0.74, 2, 0.42)
    if (group >= 3 && beat % 4 === 2) note(beat, beat < 18 ? 66 : 69, 3.6, 4, 0.57)
    if (group === 4 && beat % 2 === 0) note(beat, key + 12, 1.2, 0, 0.25)
    beat += d
  }
  // Distinct answers even within one orchestration.
  const answers = [[74], [69, 74], [78, 76, 74], [81, 78, 69, 74], [81, 83, 81, 78, 76, 86]][
    variation
  ]
  for (const key of answers.slice(0, -1)) {
    note(beat, key, 1.25, 3, 0.95)
    if (variation >= 3) note(beat, key - 12, 1, 1, 0.6)
    beat += 1.5
  }
  const duration = 3 + group + variation * 0.45
  note(beat, answers.at(-1), duration, 3, 1)
  for (let i = 0; i < group + 1; i++) {
    note(beat, [62, 69, 66, 50, 78][i], duration, i, 0.65)
  }
  return parts
}

// Render only the selected short mono cue. A single source owns the entire
// arrangement, so cancellation also removes every future note.
export function renderCue(ctx, tier) {
  const parts = fanfare(tier)
  const rate = 24000,
    tick = 0.087
  const length = Math.max(...parts.map((p) => p.at + p.duration))
  const buffer = ctx.createBuffer(1, Math.ceil((length * tick + 0.15) * rate), rate)
  const out = buffer.getChannelData(0)
  for (const { at, key, duration, kind, level } of parts) {
    const start = Math.round(at * tick * rate),
      seconds = duration * tick
    const step = (2 * Math.PI * 440 * 2 ** ((key - 69) / 12)) / rate
    const harmonics = colors[kind]
    for (let i = 0; i < (seconds + 0.12) * rate; i++) {
      const t = i / rate
      const envelope = Math.min(1, t / 0.009) * Math.exp(-1.2 * t - 42 * Math.max(0, t - seconds))
      let wave = 0
      for (let j = 0; j < harmonics.length; j++) wave += harmonics[j] * Math.sin(step * i * (j + 1))
      out[start + i] += wave * level * envelope
    }
  }
  const peak = out.reduce((a, x) => Math.max(a, Math.abs(x)), 0.01)
  for (let i = 0; i < out.length; i++) out[i] *= 0.76 / peak
  return buffer
}
