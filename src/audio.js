import { renderCue } from './fanfare.js'
import { load, save } from './services.js'
const tones = {
  start: [185, 740, 0.22],
  boost: [330, 920, 0.084],
  tilt: [1120, 790, 0.18],
  end: [310, 49, 0.37],
}
const mute = document.querySelector('#mute'),
  volume = document.querySelector('#volume')
let muted = load('mute', false),
  ctx,
  voice,
  effect,
  music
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
export const tracks = ['east-side', 'west-side', 'old-school-hip-hop', 'block-party']
const calls = new Map()
// Decode directly to stereo at 32 kHz (about 261 s x 2 x 32000 x 4 bytes).
// All four songs fit without a second full-size PCM copy or a decode on retry.
// The live context keeps its native rate for playback, voices and effects.
const decodedTracks = new Map()
let decoder
function musicDecoder() {
  if (ctx.sampleRate <= 32000) return ctx
  try {
    return (decoder ??= new OfflineAudioContext(2, 1, 32000))
  } catch {
    return ctx
  }
}
const pcmBytes = (b) => b.length * b.numberOfChannels * Float32Array.BYTES_PER_ELEMENT
function rememberTrack(track, data) {
  // If offline decoding is unavailable, evict least recently used songs first.
  decodedTracks.delete(track)
  decodedTracks.set(track, data)
  let bytes = 0
  for (const b of decodedTracks.values()) bytes += pcmBytes(b)
  for (const [key, b] of decodedTracks) {
    if (bytes <= 64 * 1024 ** 2) break
    decodedTracks.delete(key)
    bytes -= pcmBytes(b)
  }
}
const audible = () => !muted && +volume.value > 0 && !document.hidden

// Deadline includes response body and decode. Some implementations leave a
// pending promise even after abort(), so never await that promise in isolation.
async function buffer(path, signal, context = ctx) {
  const abort = new AbortController()
  const cancel = () => abort.abort()
  signal?.addEventListener('abort', cancel, { once: true })
  let timer
  try {
    const read = async () => {
      const response = await fetch(new URL('../assets/' + path, import.meta.url), {
        signal: abort.signal,
      })
      if (!response.ok) throw Error('audio response')
      const data = await response.arrayBuffer()
      if (abort.signal.aborted) throw Error('expired')
      const decoded = await context.decodeAudioData(data)
      if (!decoded.duration) throw Error('empty')
      return decoded
    }
    return await Promise.race([
      read(),
      new Promise((_, reject) => {
        timer = setTimeout(cancel, 4500)
        abort.signal.addEventListener('abort', () => reject(Error('cancelled')), { once: true })
      }),
    ])
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }
}

function preload() {
  for (const word of ['great', 'NICE', 'bad']) {
    if (calls.has(word)) continue
    calls.set(word, null)
    buffer('voice/' + word + '.wav').then(
      (data) => calls.set(word, data),
      () => calls.delete(word),
    )
  }
}

function unlock() {
  if (!audible()) return
  try {
    if (!ctx || ctx.state === 'closed') {
      detach(music)
      ctx = new AudioContext()
      ctx.onstatechange = () => {
        if (!music?.playing || !audible()) return
        if (ctx.state === 'running') startLoop(music)
        else detach(music)
      }
    }
    if (ctx.state !== 'running')
      ctx
        .resume()
        .then(() => startLoop(music))
        .catch(() => {})
  } catch {}
}
// A cancelled voice never runs onended. Disconnect its gain on both paths.
const gains = new WeakMap()
function releaseNode(node) {
  node.onended = null
  node.disconnect()
  gains.get(node)?.disconnect()
  gains.delete(node)
}
function stop(node) {
  if (!node) return
  releaseNode(node)
  try {
    node.stop()
  } catch {}
}
let cue, cueGain, prepared
export function prepareCue(tier) {
  prepared = null
  if (!ctx || !audible()) return
  try {
    prepared = { tier, buffer: renderCue(ctx, tier) }
  } catch {}
}
export function playCue(tier) {
  if (!audible() || ctx?.state !== 'running') return
  try {
    if (prepared?.tier !== tier) prepareCue(tier)
    if (!prepared) return
    cue = ctx.createBufferSource()
    cue.buffer = prepared.buffer
    cueGain = ctx.createGain()
    cueGain.gain.value = volume.value * 0.008
    cue.connect(cueGain).connect(ctx.destination)
    cue.start()
  } catch {}
}
export function silence() {
  stop(cue)
  cueGain?.disconnect()
  cue = cueGain = null
  stop(voice)
  stop(effect)
  voice = effect = null
}
export function sound(event) {
  if (!ctx || !audible()) return
  try {
    if (!tones[event] && !calls.get(event)) return
    const gain = ctx.createGain(),
      t = ctx.currentTime
    gain.connect(ctx.destination)
    if (!tones[event]) {
      const clip = calls.get(event)
      stop(voice)
      voice = ctx.createBufferSource()
      voice.buffer = clip
      gain.gain.value = volume.value * 0.01
      voice.connect(gain)
      const source = voice
      gains.set(source, gain)
      source.onended = () => {
        releaseNode(source)
        if (voice === source) voice = null
      }
      voice.start()
      return
    }
    stop(effect)
    const [a, b, d] = tones[event]
    const osc = (effect = ctx.createOscillator())
    osc.type = event === 'tilt' ? 'triangle' : 'sine'
    osc.frequency.setValueAtTime(a, t)
    osc.frequency.exponentialRampToValueAtTime(b, t + d)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(volume.value * (voice ? 0.0006 : 0.0016), t + 0.008)
    if (event === 'tilt') {
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065)
      gain.gain.linearRampToValueAtTime(volume.value * 0.0012, t + 0.087)
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, t + d)
    osc.connect(gain)
    gains.set(osc, gain)
    osc.onended = () => {
      releaseNode(osc)
      if (effect === osc) effect = null
    }
    osc.start()
    osc.stop(t + d)
  } catch {}
}

// Only an active session owns a source. Capture the audio clock before
// detaching, even if the browser has already suspended its context.
function detach(song) {
  if (!song?.node) return
  song.offset =
    (song.offset + Math.max(0, song.node.context.currentTime - song.started)) % song.buffer.duration
  stop(song.node)
  song.gain.disconnect()
  song.node = null
}
let suspending
function startLoop(song) {
  if (
    !song ||
    song !== music ||
    suspending?.context === ctx ||
    !song.playing ||
    !audible() ||
    !song.buffer ||
    song.node ||
    ctx?.state !== 'running'
  )
    return
  try {
    const node = ctx.createBufferSource()
    node.buffer = song.buffer
    node.loop = true
    song.gain = ctx.createGain()
    song.gain.gain.value = volume.value * 0.004
    node.connect(song.gain).connect(ctx.destination)
    node.onended = () => {
      if (song.node !== node) return
      detach(song)
      startLoop(song)
    }
    node.start(0, song.offset)
    song.node = node
    song.lastClock = undefined
    song.started = ctx.currentTime
  } catch {
    // A failed start leaves the decoded buffer available to the watchdog.
  }
}

function cancelLoad(song) {
  song?.controller?.abort()
  if (song) song.controller = null
}
async function loadMusic(song) {
  if (song.buffer || song.controller || !audible() || !ctx) return
  const controller = (song.controller = new AbortController())
  const { signal } = controller
  try {
    // Two attempts per track, then walk the other three exactly once.
    for (let i = 0; i < tracks.length * 2; i++) {
      if (i) await new Promise((resolve) => setTimeout(resolve, i % 2 ? 300 : 150))
      if (signal.aborted || music !== song || !audible()) return
      const track = tracks[(song.first + Math.floor(i / 2)) % tracks.length]
      try {
        const data =
          decodedTracks.get(track) ?? (await buffer('bgm/' + track + '.mp3', signal, musicDecoder()))
        if (signal.aborted || music !== song) return
        rememberTrack(track, data)
        song.buffer = data
        startLoop(song)
        return
      } catch {}
    }
    // Exhausted: wait for connectivity or a gesture, never spin forever.
  } finally {
    if (song.controller === controller) song.controller = null
  }
}

function recover() {
  if (!audible()) return
  unlock()
  if (!music || !ctx) return
  preload()
  loadMusic(music)
  startLoop(music)
}
export function prepareMusic() {
  stopMusic()
  music = { first: Math.floor(Math.random() * tracks.length), playing: false, offset: 0 }
  recover()
}
export function playMusic() {
  if (!music) return
  music.playing = true
  recover()
}
export function pauseMusic() {
  if (!music) return
  music.playing = false
  detach(music)
}
export function stopMusic() {
  pauseMusic()
  cancelLoad(music)
  music = null
}

function settings() {
  update()
  if (!audible()) {
    silence()
    detach(music)
    cancelLoad(music)
  } else {
    if (cueGain) cueGain.gain.value = volume.value * 0.008
    if (music?.node) music.gain.gain.value = volume.value * 0.004
    recover()
  }
}
mute.onclick = () => {
  muted = !muted
  save('mute', muted)
  settings()
}
volume.oninput = () => {
  save('volume', +volume.value)
  settings()
}
for (const type of ['pointerdown', 'click'])
  document.addEventListener(type, (e) => {
    if (!mute.contains(e.target) && e.target !== volume) recover()
  })
window.addEventListener('online', recover)
setInterval(() => {
  if (!music?.playing || !audible()) return
  if (ctx?.state !== 'running') unlock()
  if (!ctx) return
  const current = ctx.currentTime
  if (music.node && ctx.state === 'running' && current === music.lastClock) {
    detach(music)
    // WebKit may report running even though the rendering clock stalled.
    // A running context can stay 'running' until suspend actually completes.
    // Block simultaneous taps from allocating a replacement in that interval.
    const attempt = (suspending = { context: ctx })
    const finish = () => {
      if (suspending !== attempt) return
      clearTimeout(timer)
      suspending = null
      if (ctx !== attempt.context || !music?.playing || !audible()) return
      unlock()
      startLoop(music)
    }
    const timer = setTimeout(finish, 2000)
    try { ctx.suspend().then(finish, finish) } catch { finish() }
    return
  }
  music.lastClock = current
  startLoop(music)
}, 1000)
update()
