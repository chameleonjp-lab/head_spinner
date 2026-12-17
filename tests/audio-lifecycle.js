// No files, external requests or playback. Model a delayed suspend() and
// interrupted, stopped and replaced sources on the same audio graph.
import assert from 'node:assert/strict'
import { setImmediate as tick } from 'node:timers/promises'

const mute = { setAttribute() {}, contains() { return false } }
const volume = {}
const connections = new Set()
let watcher, complete, starts = 0, live = 0, audio
globalThis.window = { addEventListener() {} }
globalThis.document = { querySelector: s => s === '#mute' ? mute : volume, addEventListener() {} }
globalThis.localStorage = { getItem: () => null, setItem() {} }
globalThis.setInterval = fn => { watcher = fn }
globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })
class Node {
  connect(target) { connections.add(this); return target }
  disconnect() { connections.delete(this) }
  start() { if (this.loop) { starts++; live++ } }
  stop() { if (this.loop) live-- }
}
globalThis.AudioContext = class {
  state = 'running'
  currentTime = 1
  sampleRate = 32000
  constructor() { audio = this }
  createGain() {
    return Object.assign(new Node(), { gain: {
      setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
    } })
  }
  createBufferSource() { return Object.assign(new Node(), { context: this }) }
  createOscillator() { return Object.assign(new Node(), { frequency: this.createGain().gain }) }
  async decodeAudioData() { return { duration: 8, length: 32, numberOfChannels: 2 } }
  suspend() {
    return new Promise(resolve => { complete = () => { this.state = 'suspended'; resolve() } })
  }
  async resume() { this.state = 'running' }
}

const a = await import('../src/audio.js')
a.prepareMusic()
a.playMusic()
await tick()
assert.equal(live, 1)
watcher()
watcher()
assert.equal(live, 0, 'no restart while suspend is pending')
a.playMusic()
watcher()
assert.equal(starts, 1)
complete()
await tick()
assert.equal(live, 1)
assert.equal(starts, 2)
audio.state = 'interrupted'
audio.onstatechange()
assert.equal(live, 0)
a.playMusic()
await tick()
assert.equal(live, 1)
for (let i = 0; i < 100; i++) {
  a.sound('boost')
  a.sound('great')
}
a.silence()
a.stopMusic()
assert.equal(live, 0)
assert.equal(connections.size, 0, 'all interrupted voices, effects and gains detached')
console.log('Audio lifecycle PASS')
