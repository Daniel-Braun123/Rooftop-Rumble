import { createSeededRandom } from '../utils/random'
import type { State } from './arena'
import { isGrounded } from './rounds'
const pref = localStorage
let output: GainNode | undefined
let quiet = pref.quiet === '1'
function unlock() {
  if (quiet) return
  if (!audio) {
    audio = new AudioContext()
    output = audio.createGain()
    output.gain.value = Number(pref.volume ?? 70) / 100
    output.connect(audio.destination)
  }
  if (audio.state === 'suspended') void audio.resume()
}
export function audioSettings(muted: boolean) {
  quiet = muted
  unlock()
  if (output && audio)
    output.gain.setTargetAtTime(muted ? 0 : Number(pref.volume ?? 70) / 100, audio.currentTime, 0.01)
}
document.addEventListener('keydown', unlock)
let audio: AudioContext | undefined
const rand = createSeededRandom(44)
export function noise(length = 0.07, frequency = 950, vol = 0.18) {
  if (quiet || !audio || audio.state !== 'running') return
  const b = audio.createBuffer(1, Math.floor(audio.sampleRate * length), audio.sampleRate),
    v = b.getChannelData(0)
  for (let i = 0; i < v.length; i++) v[i] = (rand() * 2 - 1) * (1 - i / v.length) ** 2
  const src = audio.createBufferSource(),
    filter = audio.createBiquadFilter(),
    gain = audio.createGain()
  filter.type = 'lowpass'
  filter.frequency.value = frequency
  gain.gain.value = vol
  src.buffer = b
  src.connect(filter).connect(gain).connect(output!)
  src.start()
}
export function tone(from: number, to: number, duration: number, type: OscillatorType, volume: number) {
  if (quiet || audio?.state !== 'running') return
  const osc = audio.createOscillator(),
    gain = audio.createGain(),
    now = audio.currentTime
  osc.type = type
  osc.frequency.setValueAtTime(from, now)
  osc.frequency.exponentialRampToValueAtTime(to, now + duration)
  gain.gain.setValueAtTime(0.001, now)
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration)
  osc.connect(gain).connect(output!)
  osc.start(now)
  osc.stop(now + duration)
}
export function actionSound(action: string) {
  switch (action) {
    case 'cover':
      noise(0.18, 430, 0.52)
      tone(310, 130, 0.18, 'triangle', 0.11)
      break
    case 'splash':
      tone(126, 40, 0.34, 'sine', 0.26)
      noise(0.33, 620, 0.9)
      noise(0.63, 3600, 0.23)
      break
    case 'dash':
      noise(0.16, 3800, 0.25)
      break
    case 'dive':
      noise(0.12, 750, 0.28)
      break
    case 'counter':
    case 'brace':
      noise(0.11, 4800, 0.34)
      break
    case 'miss':
      noise(0.115, 3400, 0.14)
      break
    case 'power':
    case 'throw':
      tone(110, 510, 0.2, 'sine', 0.065)
      noise(0.22, 1300, 0.32)
      break
    case 'combo':
    case 'slam':
      noise(0.26, 410, 0.84)
      noise(0.09, 2050, 0.28)
      break
    case 'spring':
      tone(155, 590, 0.21, 'sine', 0.13)
      break
    case 'vent':
      noise(0.35, 1850, 0.29)
      break
    case 'grab':
      noise(0.18, 1450, 0.31)
      noise(0.06, 3800, 0.11)
      break
    case 'catch':
      noise(0.1, 850, 0.5)
      tone(132, 60, 0.105, 'sine', 0.18)
      tone(990, 370, 0.07, 'triangle', 0.11)
      noise(0.04, 3800, 0.24)
      break
    case 'assist':
      tone(392, 784, 0.28, 'triangle', 0.13)
      tone(587, 1175, 0.34, 'sine', 0.085)
      noise(0.23, 2100, 0.14)
      break
    case 'save':
      noise(0.36, 2450, 0.17)
      tone(350, 620, 0.13, 'triangle', 0.09)
      break
    case 'free':
      tone(350, 620, 0.13, 'triangle', 0.09)
      break
    case 'hit':
      tone(137 + rand() * 12, 51, 0.13, 'sine', 0.22)
      noise(0.095, 820, 0.56)
      break

    case 'out':
      tone(270, 78, 0.28, 'triangle', 0.1)
      break
    default:
      noise(0.07, 1450, 0.2)
  }
}
document.addEventListener(
  'click',
  (e) => {
    unlock()
    if ((e.target as Element).closest('button')) noise(0.045, 2700)
  },
  true,
)

let beat = 0,
  due = 0,
  ambience = 0,
  duck = 0,
  win = 0
const steps = new Map<number, number>()
export function audioTransition(s: State, prev?: State) {
  if (s.phase !== prev?.phase || prev.round !== s.round) {
    steps.clear()
    if (prev?.phase === 'play' && (s.phase === 'end' || s.phase === 'score') && s.winner >= 0) win = 4
    else win = 0
    due = 0
    beat = 0
    if (s.phase === 'play') tone(520, 790, 0.26, 'triangle', 0.13)
  }
  if (s.pause !== undefined || s.phase !== 'play' || !prev || prev.phase !== 'play') return
  for (const p of s.players) {
    const before = prev.players.find((q) => q.id === p.id)
    if (!before || !p.alive || !isGrounded(s.mapId, s.round, p, s.time)) continue
    const speed = Math.hypot(p.vx, p.vz),
      was = Math.hypot(before.vx, before.vz)
    const metal = s.mapId === 'werft' || s.mapId === 'radar' || (s.mapId === 'frachtkai' && Math.abs(p.x) < 2)
    if (before.vy < -3) {
      noise(0.15, 420 + rand() * 110, 0.38)
      tone(metal ? 285 : 100, 57, 0.16, 'triangle', 0.12)
    } else if (was > 4 && speed < 2) {
      tone(970 + rand() * 70, 490, 0.105, 'sine', 0.047)
    } else if (speed > 1.3 && s.time > (steps.get(p.id) ?? 0)) {
      steps.set(p.id, s.time + 1.23 / speed)
      noise(0.058, (metal ? 2900 : 690) + rand() * 230, 0.09)
      tone((metal ? 300 : 113) + rand() * 17, metal ? 195 : 60, 0.071, 'triangle', 0.027)
    }
  }
}
export function warningSound() {
  if (!audio) return
  duck = audio.currentTime + 1.3
  tone(580, 450, 0.12, 'triangle', 0.11)
  noise(0.18, 1700, 0.27)
}
// Finite notes only. Use audio time to avoid queuing catch-up beats after a hidden tab.
export function soundtrack(s?: State) {
  if (!audio || audio.state !== 'running' || quiet) return
  const now = audio.currentTime
  const playing = s?.phase === 'play' && s.pause === undefined,
    late = playing && s.time > 43
  const volume = now < duck ? 0.15 : 1
  if (now >= due) {
    const pitches = playing
      ? [110, 165, 220, 294, 110, 196, 147, 165]
      : [146.83, 220, 293.66, 349.23, 164.81, 246.94, 329.63, 440]
    const note = pitches[beat % 8]
    if (win) {
      const n = [880, 659, 554, 440][--win]
      tone(n, n * 1.003, 0.46, 'triangle', 0.115)
      tone(n / 2, n / 2, 0.32, 'sine', 0.072)
      due = now + 0.135
    } else {
      if (beat % 4 !== 3) tone(note, note, 0.46, 'triangle', 0.031 * volume)
      if (beat % 4 === 0) tone(note / 2, note / 2, 0.88, 'sine', 0.05 * volume)
      if (playing && beat % 2 === 0) tone(104, 45, 0.11, 'sine', 0.075 * volume)
      if (late) noise(0.058, 3100, 0.053 * volume)
      beat++
      due = now + (late ? 0.198 : playing ? 0.318 : 0.455)
    }
  }
  if (now >= ambience) {
    ambience = now + 2.35 + rand() * 1.7
    switch (s?.mapId) {
      case 'frachtkai':
        tone(90, 85, 1.3, 'triangle', 0.043 * volume)
        noise(1.7, 580, 0.09 * volume)
        break
      case 'radar':
        tone(990, 990, 0.19, 'sine', 0.026 * volume)
        break
      case 'werft':
        noise(0.58, 1340, 0.08 * volume)
        tone(328, 318, 0.58, 'triangle', 0.034 * volume)
        break
      case 'parkdeck':
        tone(118, 69, 1.31, 'sawtooth', 0.012 * volume)
        break
      default:
        noise(1.3, 470, 0.08 * volume)
        tone(183, 167, 0.8, 'sine', 0.02 * volume)
    }
  }
}
