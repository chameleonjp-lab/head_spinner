import { load, save } from './services.js'
const tones = {
  start: [185, 740, 0.22],
  boost: [330, 920, 0.084],
  tilt: [680, 510, 0.15],
  great: [880, 1760, 0.21],
  NICE: [587, 880, 0.17],
  bad: [175, 65, 0.16],
  end: [310, 49, 0.37],
}
const mute = document.querySelector('#mute'),
  volume = document.querySelector('#volume')
let muted = load('mute', false),
  ctx,
  voice
volume.value = load('volume', 24)
function update() {
  mute.setAttribute('aria-pressed', String(muted))
  mute.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M2 9h4l5-5v16l-5-5H2Z"/><path d="' +
    (muted
      ? 'M15 9l6 6m0-6-6 6'
      : !Number(volume.value)
        ? 'M16 12h6'
        : 'M15 8q4 4 0 8m3-11q7 7 0 14') +
    '"/></svg>'
}
function unlock() {
  if (muted || !Number(volume.value)) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
  } catch {}
}
export function silence() {
  try {
    voice?.stop()
  } catch {}
  voice = null
}
export function sound(event) {
  if (!ctx || muted || !Number(volume.value) || document.hidden) return
  try {
    silence()
    const [a, b, d] = tones[event],
      t = ctx.currentTime
    const osc = ctx.createOscillator(),
      gain = ctx.createGain()
    osc.type = event === 'bad' ? 'triangle' : 'sine'
    osc.frequency.setValueAtTime(a, t)
    osc.frequency.exponentialRampToValueAtTime(b, t + d)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(volume.value * 0.002, t + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + d)
    osc.connect(gain).connect(ctx.destination)
    osc.onended = () => {
      osc.disconnect()
      gain.disconnect()
      if (voice === osc) voice = null
    }
    osc.start()
    osc.stop(t + d)
    voice = osc
  } catch {}
}
mute.onclick = () => {
  muted = !muted
  save('mute', muted)
  update()
  if (muted) silence()
  else unlock()
}
volume.oninput = () => {
  save('volume', +volume.value)
  silence()
  update()
  unlock()
}
document.addEventListener('pointerdown', (e) => {
  if (!mute.contains(e.target)) unlock()
})
document.addEventListener('click', (e) => {
  if (!mute.contains(e.target)) unlock()
})
update()

// Only fetch one track per round. A stale decode must never play over a retry.
export const tracks = ['east-side', 'west-side', 'old-school-hip-hop', 'block-party']
let music
export function prepareMusic() {
  stopMusic()
  unlock()
  if (!ctx || muted || !Number(volume.value)) return
  const track = tracks[Math.floor(Math.random() * tracks.length)]
  const song = { controller: new AbortController(), playing: false, offset: 0 }
  music = song
  fetch(new URL(`../assets/bgm/${track}.mp3`, import.meta.url), { signal: song.controller.signal })
    .then((response) => {
      if (!response.ok) throw Error('BGM')
      return response.arrayBuffer()
    })
    .then((bytes) => music === song && ctx.decodeAudioData(bytes))
    .then((buffer) => {
      if (music !== song) return
      song.buffer = buffer
      if (song.playing) playMusic()
    })
    .catch(() => {
      // A missing track should leave the game and sound effects usable.
      if (music === song) stopMusic()
    })
}

export function playMusic() {
  if (!music || muted || !Number(volume.value) || document.hidden) return
  unlock()
  music.playing = true
  if (!music.buffer || music.node) return
  try {
    const node = ctx.createBufferSource()
    node.buffer = music.buffer
    node.loop = true
    const gain = ctx.createGain()
    gain.gain.value = volume.value * 0.005
    node.connect(gain).connect(ctx.destination)
    node.onended = () => {
      node.disconnect()
      gain.disconnect()
    }
    node.start(0, music.offset)
    music.node = node
    music.started = ctx.currentTime
  } catch {
    stopMusic()
  }
}

export function pauseMusic() {
  if (!music) return
  music.playing = false
  if (!music.node) return
  music.offset = (music.offset + ctx.currentTime - music.started) % music.buffer.duration
  music.node.stop()
  music.node = null
}

export function stopMusic() {
  pauseMusic()
  music?.controller.abort()
  music = null
}
