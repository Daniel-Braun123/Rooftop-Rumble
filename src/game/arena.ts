export const colors = ['#21dece', '#ff712e', '#fff1cf', '#bd8aff']
export const names = ['Mika', 'Juno', 'Bo', 'Lou']
import { inside, surfaceHeight, coverBetween, coverEntry, hitsCover, mapIds, type MapId } from './maps.ts'
import { routeTo } from './navigation.ts'
import {
  waves,
  layout,
  floor,
  pulseAt,
  pulseHalfWidth,
  waterLevel,
  duration,
  spawnsFor,
  surfacesFor,
  coversFor,
  rulesFor,
  groundHeight,
  isGrounded,
} from './rounds.ts'
export { floor, waves }
export const tiles = layout(1)
const hz = 60
export const dt = 1 / hz
const firstStep = (seconds: number) => Math.ceil(seconds * hz)
export const timing = {
  grace: 0.09,
  buffer: 0.12,
  combo: 1.48,
  hold: 1.5,
  hang: 2,
  pull: 0.7,
  climb: 0.45,
  parry: 0.29,
}
export const gripSteps = {
  start: firstStep(0.25),
  end: Math.floor(0.55 * hz),
  throw: firstStep(0.6),
  power: firstStep(1.04),
  release: firstStep(timing.hold),
}
export const canEscape = (step: number) => step >= gripSteps.start && step <= gripSteps.end
export const empty = () => ({ x: 0, z: 0, jump: false, push: false, grab: false })
export type Input = ReturnType<typeof empty> & {
  dodge?: boolean
  dodgeDirection?: { x: number; z: number }
  pushDirection?: { x: number; z: number }
  grabbedAtPush?: boolean
  grabbedAtJump?: boolean
}
// Several key events can arrive before a tick. Movement follows the latest
// packet, but an action belongs to the direction held at its key-down.
export function queueInput(prev: Input, next: Input): Input {
  const { x, z } = next
  return {
    x,
    z,
    grab: next.grab,
    dodge: prev.dodge || next.dodge,
    dodgeDirection: next.dodge ? { x, z } : prev.dodgeDirection,
    jump: prev.jump || next.jump,
    push: prev.push || next.push,
    pushDirection: next.push ? { x, z } : prev.pushDirection,
    grabbedAtPush: next.push ? next.grab : prev.grabbedAtPush,
    grabbedAtJump: next.jump ? next.grab : prev.grabbedAtJump,
  }
}
export function player(id: number, name: string, bot = false) {
  return {
    id,
    name,
    bot,
    online: true,
    ready: bot,
    score: 0,
    alive: false,
    participant: false,
    x: 0,
    z: 0,
    y: 0,
    vx: 0,
    vz: 0,
    vy: 0,
    dx: 0,
    dz: 1,
    stun: 0,
    guard: 0,
    cd: 0,
    hang: 0,
    climb: 0,
    assisted: false,
    climbX: 0,
    climbZ: 0,
    climbY: 0,
    edgeX: 0,
    edgeZ: 0,
    edgeY: 0,
    holding: -1,
    held: -1,
    gripStep: 0,
    grip: 0, // seconds for legacy diagnostics
    pull: 0,
    tried: false,
    grabs: 0,
    lock: false,
    action: '',
    flash: 0,
    dash: 0,
    parry: 0,
    dodgeCD: 0,
    slam: false,
    slamCD: 0,
    follow: 0,
    comboTarget: -1,
    hitBy: -1,
    blame: 0,
    impact: '',
    impulse: 0,
    chain: false,
    lastWave: 0,
    protectedAt: -1,
    kos: 0,
    groundGrace: 0,
    jumpBuffer: 0,
    throwBuffer: 0,
  }
}
export type Player = ReturnType<typeof player>
export type Reaction = {
  seq: number
  id: number
  kind: 'splash' | 'cover' | 'catch' | 'assist' | 'save'
  x: number
  z: number
  dx: number
  dz: number
}
function react(s: State, p: Player, kind: Reaction['kind'], x: number, z: number, dx = p.dx, dz = p.dz) {
  // Up to four contacts per step. A retried training round clears the log.
  const seq = Math.max(Math.round(s.time * hz) * 8, (s.events.at(-1)?.seq ?? 0) + 1)
  s.events.push({ seq, kind, id: p.id, x, z, dx, dz })
  if (s.events.length > 8) s.events.shift()
}
export type Result = Readonly<{
  winner: number
  highlight: string
  players: readonly Readonly<Pick<Player, 'id' | 'name' | 'score'>>[]
}>
export type State = {
  events: Reaction[]
  result?: Result
  code: string
  host: number
  phase: 'lobby' | 'count' | 'play' | 'score' | 'end'
  time: number
  wait: number
  pause?: number
  notice?: string
  round: number
  mapId: MapId
  players: Player[]
  winner: number
  training: boolean
  selected?: MapId
  level: 'easy' | 'normal' | 'hard'
  highlight: string
}
export const room = (code: string, host: number, training = false): State => ({
  code,
  host,
  phase: 'lobby',
  time: 0,
  wait: 0,
  round: 0,
  mapId: 'baustellendach',
  players: [],
  events: [],
  winner: -1,
  training,
  level: 'normal',
  highlight: '',
})
const clamp = (v: number, l: number, h: number) => Math.min(h, Math.max(v, l))
const dist = (p: Pick<Player, 'x' | 'z'>, q: Pick<Player, 'x' | 'z'>) => Math.hypot(p.x - q.x, p.z - q.z)
// Clip a contact segment against decks, including the inclined undersides.
function blockedContact(s: State, p: Player, q: Player, height = 0.8) {
  if (coverBetween(coversFor(s.mapId), p.x, p.z, q.x, q.z, (p.y + q.y) / 2 + height)) return true
  if (s.mapId !== 'werft' && s.mapId !== 'parkdeck') return false
  for (const tile of surfacesFor(s.mapId, s.round)) {
    if (tile.at <= s.time || !tile.y) continue
    let enter = 0,
      exit = 1
    const bottom = p.y + height - surfaceHeight(tile, p.x, p.z)
    const end = (q.hang ? q.edgeY + 0.1 : q.y + height) - surfaceHeight(tile, q.x, q.z)
    for (const [a, b, size] of [
      [p.x - tile.x, q.x - tile.x, tile.w * 0.5],
      [p.z - tile.z, q.z - tile.z, tile.d * 0.5],
      [bottom + 0.16, end + 0.16, 0.16],
    ]) {
      if (a === b) {
        if (Math.abs(a) > size) enter = 2
        continue
      }
      const l = (-size - a) / (b - a),
        r = (size - a) / (b - a)
      enter = Math.max(enter, Math.min(l, r))
      exit = Math.min(exit, Math.max(l, r))
    }
    if (enter <= exit) return true
  }
  return false
}
export function target(s: State, p: Player, r = 1.62) {
  return s.players
    .filter(
      (q) =>
        q !== p &&
        q.alive &&
        !q.climb &&
        q.held < 0 &&
        q.holding < 0 &&
        q.guard <= 0 &&
        dist(q, p) < r &&
        Math.abs(p.y - q.y) < 1.65 &&
        !blockedContact(s, p, q) &&
        (q.x - p.x) * p.dx + (q.z - p.z) * p.dz >= dist(p, q) * 0.46,
    )
    .sort((a, b) => dist(p, a) - dist(p, b))[0]
}
function act(p: Player, name: string) {
  p.action = name
  p.flash = 0.27
}
export function resetRound(s: State, random = Math.random) {
  if (!s.training && s.players.filter((p) => p.online).length < 2) return
  const mapId =
    s.training && s.selected && mapIds.includes(s.selected)
      ? s.selected
      : mapIds[Math.floor(random() * mapIds.length)]
  initializeRound(s, mapId)
}
export function initializeRound(s: State, mapId: MapId) {
  if (!s.training && s.players.filter((p) => p.online).length < 2) return
  delete s.notice
  delete s.pause
  delete s.result
  s.events = []
  s.round++
  s.mapId = mapId
  s.wait = 3
  s.phase = 'count'
  s.time = 0
  s.winner = -1
  s.highlight = ''
  const spawn = spawnsFor(s.mapId)
  s.players.forEach((p, i) => {
    const [x, z] = spawn[((s.players.length === 2 ? i * 2 : i) + s.round - 1) % 4]
    Object.assign(p, player(p.id, p.name, p.bot), {
      online: p.online,
      score: p.score,
      alive: p.online,
      participant: p.online,
      x,
      z,
      dx: -x / Math.hypot(x, z),
      dz: -z / Math.hypot(x, z),
    })
  })
}
export function release(s: State, p: Player) {
  const q = s.players.find((v) => v.id === (p.held >= 0 ? p.held : p.holding))
  if (q) {
    q.held = q.holding = -1
    q.gripStep = q.grip = q.pull = q.throwBuffer = 0
    q.cd = Math.max(q.cd, 0.2)
  }
  p.held = p.holding = -1
  p.gripStep = p.grip = p.pull = 0
  p.throwBuffer = 0
  p.cd = Math.max(p.cd, 0.2)
}
export const dashCooldown = 1.8
export const slamCooldown = 2.3
export const slamRadius = 3.15
// Resolve defense before attacks so a simultaneous parry never depends on seat order.
function defense(p: Player, a: Input, s: State) {
  if (
    !a.dodge ||
    p.dodgeCD > 0 ||
    p.stun > 0 ||
    p.holding >= 0 ||
    p.held >= 0 ||
    p.slam ||
    p.hang > 0 ||
    p.climb > 0 ||
    (s.mapId === 'baustellendach' ? p.y !== 0 : !isGrounded(s.mapId, s.round, p, s.time))
  )
    return
  p.dodgeCD = dashCooldown
  const { x, z } = a.dodgeDirection ?? a
  const n = Math.hypot(x, z)
  if (n > 0.1) {
    p.dx = x / n
    p.dz = z / n
    p.dash = 0.175
    p.guard = Math.max(p.guard, 0.22)
    p.vx = p.dx * 13.5
    p.vz = p.dz * 13.5
    act(p, 'dash')
  } else {
    p.parry = timing.parry
    p.vx = p.vz = 0
    act(p, 'brace')
  }
}
function launch(
  q: Player,
  x: number,
  z: number,
  speed: number,
  lift: number,
  stun: number,
  source: number,
  kind: string,
) {
  const norm = Math.hypot(x, z) || 1
  q.vx = (x / norm) * speed
  q.vz = (z / norm) * speed
  q.vy = lift
  q.hang = q.groundGrace = q.jumpBuffer = q.parry = q.dash = q.throwBuffer = 0
  q.slam = false
  q.stun = stun
  q.guard = stun + 0.29
  q.impulse++
  q.hitBy = source
  q.blame = 2.4
  q.impact = kind
  q.chain = kind === 'throw' || kind === 'power'
  act(q, 'hit')
}
function reflect(p: Player, q: Player) {
  if (q.parry <= 0) return false
  q.parry = 0
  q.guard = 0.42
  q.cd = 0
  act(q, 'counter')
  launch(p, p.x - q.x, p.z - q.z, 9.5, 3.9, 0.39, q.id, 'counter')
  return true
}
function strike(p: Player, q: Player, throwing: boolean, charge = 0) {
  if (!throwing && reflect(p, q)) return
  const heavy = charge >= gripSteps.power
  const combo = !throwing && p.follow > 0 && p.comboTarget === q.id
  const force = throwing ? (heavy ? 12.1 : 9.45) : combo ? 10.9 : 8.35
  const duration = throwing ? (heavy ? 0.62 : 0.51) : combo ? 0.42 : 0.255
  act(p, throwing ? (heavy ? 'power' : 'throw') : combo ? 'combo' : 'push')
  if (!throwing) {
    p.follow = combo ? 0 : timing.combo
    p.comboTarget = q.id
    // A slight lunge lets the attacker follow a first shove, without teleporting.
    p.vx += p.dx * 2
    p.vz += p.dz * 2
  }
  launch(
    q,
    throwing ? p.dx : q.x - p.x,
    throwing ? p.dz : q.z - p.z,
    force,
    throwing ? (heavy ? 6.25 : 5.25) : combo ? 4.8 : 2.85,
    duration,
    p.id,
    throwing ? (heavy ? 'power' : 'throw') : combo ? 'combo' : 'push',
  )
  p.cd = throwing ? 0.5 : 0.36
}
function groundSlam(p: Player, live: Player[], s: State) {
  p.slam = false
  p.cd = 0.55
  p.vx *= 0.25
  p.vz *= 0.25
  act(p, 'slam')
  for (const q of live) {
    const range = dist(p, q)
    if (
      p === q ||
      range > slamRadius ||
      q.y < Math.max(0, p.y - 0.65) ||
      q.y > p.y + 0.65 ||
      blockedContact(s, p, q, 0.65) ||
      q.held >= 0 ||
      q.holding >= 0 ||
      q.guard > 0 ||
      q.parry > 0
    )
      continue
    launch(q, q.x - p.x, q.z - p.z, 11.5 - range * 1.5, 4, 0.355, p.id, 'slam')
  }
}
function hazards(s: State, live: Player[]) {
  const wave = pulseAt(s.round, s.time, s.mapId)
  if (!wave || wave.age < 0) return
  for (const p of live) {
    if (p.lastWave === wave.at || Math.abs(Math.hypot(p.x, p.z) - wave.radius) > pulseHalfWidth) continue
    p.lastWave = wave.at
    if (p.y > 0.4 || p.y < 0 || p.guard > 0 || p.parry > 0 || p.climb > 0) continue
    const entry = coverEntry(coversFor(s.mapId), 0, 0, p.x, p.z, p.y + 0.25)
    if (entry !== Infinity) {
      p.protectedAt = s.time
      react(s, p, 'cover', entry * p.x, entry * p.z)
      continue
    }
    if (p.held >= 0 || p.holding >= 0) release(s, p)
    const center = Math.hypot(p.x, p.z) < 0.05
    launch(p, center ? p.dx : p.x, center ? p.dz : p.z, 10.8, 4, 0.38, -1, 'pulse')
  }
}
function domino(p: Player, q: Player) {
  if (
    !p.chain ||
    p.stun <= 0 ||
    q.guard > 0 ||
    q.held >= 0 ||
    q.holding >= 0 ||
    q.parry > 0 ||
    q.id === p.hitBy
  )
    return
  const speed = Math.hypot(p.vx, p.vz)
  if (speed < 5 || (q.x - p.x) * p.vx + (q.z - p.z) * p.vz <= 0) return
  launch(q, p.vx, p.vz, speed * 0.85, 4.35, 0.4, p.hitBy, 'domino')
  p.chain = false
  p.vx *= 0.55
  p.vz *= 0.55
}
function catchEdge(p: Player, s: State) {
  let best = 0.96,
    ex = 0,
    ez = 0,
    ey = 0
  for (const a of surfacesFor(s.mapId, s.round)) {
    if (a.at <= s.time || a.slopeX || a.slopeZ) continue
    if (inside(a, p.x, p.z) || p.y >= a.y || p.y < a.y - 0.83) continue
    const x = clamp(p.x, a.x - a.w / 2 + 0.02, a.x + a.w / 2 - 0.02),
      z = clamp(p.z, a.z - a.d / 2 + 0.02, a.z + a.d / 2 - 0.02)
    const d = Math.hypot(x - p.x, z - p.z)
    if (d > 0.001) {
      const outside = groundHeight(
        s.mapId,
        s.round,
        x + ((p.x - x) * 0.12) / d,
        z + ((p.z - z) * 0.12) / d,
        s.time,
        a.y + 0.15,
      )
      if (outside !== undefined && Math.abs(outside - a.y) < 0.2) continue
    }
    if (d < best && d > 0.001 && !hitsCover(coversFor(s.mapId), x, z, a.y)) {
      best = d
      ex = x
      ez = z
      ey = a.y
    }
  }
  if (best === 0.96) return
  p.dx = (ex - p.x) / best
  p.dz = (ez - p.z) / best
  p.edgeX = ex
  p.edgeZ = ez
  p.edgeY = ey
  p.x = ex - p.dx * 0.31
  p.z = ez - p.dz * 0.31
  p.hang = timing.hang
  p.slam = false
  p.dash = 0
  p.chain = false
  p.groundGrace = p.jumpBuffer = 0
  p.y = ey - 1.32
  p.vx = p.vy = p.vz = p.stun = 0
  act(p, 'catch')
  const hand = edgeHand(s.mapId, s.round, s.time, p, 1)
  react(s, p, 'catch', hand.x, hand.z)
}
// A corner can be narrower than the normal distance between hands.
// Keep the contact and its debris on the same surviving lip.
export function edgeHand(map: MapId, round: number, time: number, p: Player, side: number) {
  const x = p.edgeX + 0.27 * side * p.dz,
    z = p.edgeZ - 0.27 * side * p.dx
  if (groundHeight(map, round, x, z, time, p.edgeY + 0.008) === p.edgeY) return { x, z }
  const slab = surfacesFor(map, round).find(
    (v) => v.at > time && v.y === p.edgeY && inside(v, p.edgeX, p.edgeZ),
  )
  if (!slab) return { x: p.edgeX, z: p.edgeZ }
  return {
    x: clamp(x, slab.x - slab.w / 2 + 0.02, slab.x + slab.w / 2 - 0.02),
    z: clamp(z, slab.z - slab.d / 2 + 0.02, slab.z + slab.d / 2 - 0.02),
  }
}
// Choose a safe landing on the lip, sliding sideways if the centre is occupied.
function beginClimb(p: Player, s: State, helper?: Player) {
  for (const side of [0, 0.9, -0.9, 1.35, -1.35]) {
    const x = p.edgeX + 0.55 * p.dx + side * p.dz,
      z = p.edgeZ + 0.55 * p.dz - side * p.dx
    const y = groundHeight(s.mapId, s.round, x, z, s.time + timing.climb, p.edgeY + 0.07)
    if (
      y === undefined ||
      Math.abs(y - p.edgeY) > 0.08 ||
      hitsCover(coversFor(s.mapId), x, z, y) ||
      coverBetween(coversFor(s.mapId), p.edgeX, p.edgeZ, x, z, y + 0.6)
    )
      continue
    if (
      s.players.some(
        (q) =>
          q !== p && q !== helper && q.alive && Math.abs(q.y - y) < 1 && Math.hypot(q.x - x, q.z - z) < 0.83,
      )
    )
      continue
    p.climbX = x
    p.climbZ = z
    p.climbY = y
    p.climb = timing.climb
    p.assisted = !!helper
    return true
  }
  return false
}
// Substeps are shorter than the thinnest slab. Only continuous uphill motion may enter a ramp.
function sweep(p: Player, s: State, x: number, z: number) {
  const covers = coversFor(s.mapId),
    dx = x - p.x,
    dz = z - p.z
  const count = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.14))
  const blocked = (x: number, z: number) => {
    if (hitsCover(covers, x, z, p.y)) return true
    if (s.mapId === 'baustellendach') return false
    for (const tile of surfacesFor(s.mapId, s.round)) {
      if (tile.at <= s.time || tile.y === 0 || !inside(tile, x, z)) continue
      const above = surfaceHeight(tile, x, z) - p.y
      if (
        above > 0.18 &&
        above < 1.97 &&
        (!inside(tile, p.x, p.z) || surfaceHeight(tile, p.x, p.z) - p.y >= 1.97)
      )
        return true
    }
    return false
  }
  for (let i = 0; i < count; i++) {
    if (blocked(p.x + dx / count, p.z)) p.vx = 0
    else p.x += dx / count
    if (blocked(p.x, p.z + dz / count)) p.vz = 0
    else p.z += dz / count
  }
}
function move(p: Player, input: Input, s: State) {
  const t = s.time
  const original = s.mapId === 'baustellendach'
  const rules = rulesFor(s.mapId, s.round)
  const edgeExists = () => groundHeight(s.mapId, s.round, p.edgeX, p.edgeZ, t, p.edgeY + 0.008) === p.edgeY
  if (p.climb > 0) {
    p.climb = Math.max(0, p.climb - dt)
    const progress = 1 - p.climb / timing.climb
    const over = clamp((progress - 0.32) / 0.68, 0, 1)
    const reach = over * over * (3 - 2 * over)
    p.x = (p.edgeX - 0.31 * p.dx) * (1 - reach) + p.climbX * reach
    p.z = (p.edgeZ - 0.31 * p.dz) * (1 - reach) + p.climbZ * reach
    p.y = p.edgeY - 1.32 * Math.max(0, p.climb / timing.climb)
    if (!edgeExists()) {
      p.climb = 0
      p.assisted = false
      p.vy = -2
      return
    }
    if (p.climb <= 0) {
      p.x = p.climbX
      p.z = p.climbZ
      p.y = p.climbY
      if (groundHeight(s.mapId, s.round, p.x, p.z, t, p.y + 0.01) !== p.y) {
        p.vy = -2
        return
      }
      p.vy = 0
      p.guard = 0.45
      p.grabs++
      act(p, 'save')
      react(s, p, p.assisted ? 'assist' : 'save', p.x, p.z)
    }
    return
  }
  if (p.hang > 0) {
    p.hang -= dt
    const letGo = !input.grab && !(input.jump && input.grabbedAtJump)
    if (p.hang <= 0 || !edgeExists() || (letGo && p.held < 0)) {
      const helper = s.players.find((q) => q.id === p.held)
      if (helper) {
        helper.x = p.x
        helper.z = p.z
        helper.y = p.edgeY - 1
        helper.vy = -3
        release(s, p)
      }
      p.hang = 0
      p.vy = -2
    } else if (input.jump && p.held < 0 && beginClimb(p, s)) {
      p.hang = 0
    }
    return
  }
  if (p.held >= 0) return
  const on = isGrounded(s.mapId, s.round, p, t)
  p.groundGrace = on && p.stun <= 0 ? timing.grace : Math.max(0, p.groundGrace - dt)
  // A committed slam consumes any aerial jump tap, including one in the same packet.
  p.jumpBuffer = p.slam
    ? 0
    : input.jump && p.stun <= 0 && p.holding < 0
      ? timing.buffer
      : Math.max(0, p.jumpBuffer - dt)
  if (p.stun <= 0 && p.dash <= 0 && p.parry <= 0 && !p.slam) {
    const helping = p.holding >= 0 && s.players.some((q) => q.id === p.holding && q.hang)
    const f = helping ? 0.67 : p.holding >= 0 ? 3.15 : 6.5,
      steering = Math.hypot(input.x, input.z) > 0.01,
      reversing = p.vx * input.x + p.vz * input.z < -0.5,
      a = on ? (reversing ? 0.48 : steering ? 0.39 : 0.36) * rules.grip : steering ? 0.084 : 0.025
    p.vx += (input.x * f - p.vx) * a
    p.vz += (input.z * f - p.vz) * a
    if (p.groundGrace > 0 && p.jumpBuffer > 0 && p.holding < 0) {
      p.vy = 8.35
      p.y = Math.max(0, p.y)
      p.groundGrace = p.jumpBuffer = 0
      act(p, 'jump')
    }
  }
  if (
    original &&
    !p.slam &&
    t < waves[4] &&
    t >= 8 &&
    Math.round(t * 60) % 480 === 0 &&
    on &&
    Math.hypot(p.x - 4, p.z) < 1.43
  ) {
    p.vy = 10.5
    p.groundGrace = p.jumpBuffer = 0
    act(p, 'vent')
  }
  const x = p.x + p.vx * dt
  const z = p.z + p.vz * dt
  const travel = Math.hypot(x - p.x, z - p.z)
  sweep(p, s, x, z)
  const prev = p.y
  // Follow continuous ramp slopes while walking, but use gravity after stepping off a ledge.
  if (!original && on && p.vy === 0) {
    const next = groundHeight(s.mapId, s.round, p.x, p.z, t, prev + travel + 0.001)
    if (next !== undefined && Math.abs(next - prev) <= travel + 0.001) {
      p.y = next
      return
    }
  }
  p.vy -= rules.gravity * dt
  p.y += p.vy * dt
  if (!original && p.vy > 0) {
    for (const tile of surfacesFor(s.mapId, s.round)) {
      if (tile.at <= t || !inside(tile, p.x, p.z)) continue
      const ceiling = surfaceHeight(tile, p.x, p.z) - 1.97
      if (prev <= ceiling && p.y > ceiling) {
        p.y = ceiling
        p.vy = 0
      }
    }
  }
  const under = groundHeight(s.mapId, s.round, p.x, p.z, t, prev)
  if (under !== undefined && p.y <= under) {
    p.y = under
    p.vy = 0
    if (original && !p.slam && t < waves[4] && Math.hypot(p.x + 4, p.z) < 1.35) {
      p.vy = 12.2
      p.groundGrace = p.jumpBuffer = 0
      act(p, 'spring')
    }
  } else if (input.grab && p.vy < 0 && p.holding < 0 && (!original || under === undefined)) catchEdge(p, s)
}
type Plan = {
  time: number
  x: number
  z: number
  round: number
  stuck: number
  detour: number
  next: number
  intent: Input
}
const plans = new WeakMap<Player, Plan>()
function botInput(p: Player, s: State) {
  let plan = plans.get(p)
  if (!plan || plan.round !== s.round || plan.time > s.time || s.time < 0.02) {
    plan = { time: s.time, x: p.x, z: p.z, round: s.round, stuck: 0, detour: 0, next: 0, intent: empty() }
    plans.set(p, plan)
    botRoutes.delete(p)
  }
  const prev = plan.intent
  if (s.time - plan.time >= 1) {
    plan.stuck = dist(plan, p) < 0.36 && Math.hypot(prev.x, prev.z) > 0.1 ? plan.stuck + 1 : 0
    if (plan.stuck >= 2) {
      plan.detour = s.time + 1.15
      botRoutes.delete(p)
      plan.stuck = 0
    }
    plan.time = s.time
    plan.x = p.x
    plan.z = p.z
  }
  const direct = p.hang > 0 || p.holding >= 0 || p.held >= 0 || p.y < 0 || p.vy < 0
  if (direct || plan.next <= s.time) {
    const easy = s.level === 'easy',
      hard = s.level === 'hard'
    const next = ai(p, s)
    if (easy && Math.floor(s.time * 1.7 + p.id + s.round) % 4 === 1) {
      next.push = next.dodge = false
      if (p.holding < 0 && !p.hang && p.y >= 0) next.grab = false
    }
    if (p.vy < 0 && p.holding < 0 && !p.slam) next.grab = true
    if (!direct && s.time < plan.detour && s.mapId === 'baustellendach') {
      next.x = -Math.sign(p.x) * 0.65
      next.z = -Math.sign(p.z) * 0.65
    }
    const len = Math.max(1, Math.hypot(next.x, next.z))
    next.x /= len
    next.z /= len
    plan.next = s.time + (easy ? 0.126 : hard ? 0.045 : 0.093)
    plan.intent = next
    return next
  }
  return { ...prev, push: false, jump: false, dodge: false }
}
function ai(p: Player, s: State): Input {
  const input: Input = empty(),
    t = s.time
  if (p.hang > 0) {
    input.grab = true
    input.jump = p.hang < (s.level === 'hard' ? 1.5 : 1.35)
    return input
  }
  if (p.held >= 0) {
    input.jump =
      p.gripStep > Math.floor(hz * (s.level === 'hard' ? 0.28 : 0.34 + 0.03 * p.id)) &&
      (Math.floor(t) + p.id + s.round) % (s.level === 'easy' ? 6 : s.level === 'hard' ? 2 : 3) === 0
    return input
  }
  if (p.y < 0) {
    input.grab = true
    return input
  }
  const wave = pulseAt(s.round, t, s.mapId)
  if (
    wave &&
    !coverBetween(coversFor(s.mapId), 0, 0, p.x, p.z, p.y + 0.25) &&
    p.y === 0 &&
    p.holding < 0 &&
    p.lastWave !== wave.at &&
    p.id !== s.round % 4
  ) {
    const until = Math.hypot(p.x, p.z) / 6 - wave.age
    if (until > 0.17 && until < 0.34) input.jump = true
  }
  const held = s.players.find((q) => q.id === p.holding)
  if (!held && s.mapId !== 'baustellendach') return chaseAcrossMap(p, s, input)
  const hasFloor = (x: number, z: number, at: number) => {
    const height = groundHeight(s.mapId, s.round, x, z, at, p.y + 0.6)
    return height !== undefined && height >= p.y - 0.65
  }
  let x = 0,
    z = 0,
    pace = 0.84
  const beat = Math.floor(t / 1.6) + p.id + s.round
  if (!held && t < 2.4 + (p.id % 3) * 0.32) {
    const lane = [0, 0, -4, Math.sign(p.x) * 6][p.id]
    x = lane - p.x
    z = -p.z
    pace = Math.min(0.82, Math.hypot(x, z))
  } else if (held) {
    input.grab = true
    if (held.hang > 0) {
      input.x = -p.dx
      input.z = -p.dz
      return input
    }
    // Choose a real exposed edge, including the holes left by earlier waves.
    let best = Infinity
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      let run = 0.5
      while (run < 21 && hasFloor(p.x + dx * run, p.z + dz * run, t + 0.5)) run += 0.5
      const blocked = coverBetween(
        coversFor(s.mapId),
        p.x,
        p.z,
        p.x + dx * Math.min(5, run),
        p.z + dz * Math.min(5, run),
        p.y + 0.8,
      )
      // A drop to another deck is less attractive than an open side.
      const lower = groundHeight(
        s.mapId,
        s.round,
        p.x + dx * (run + 0.75),
        p.z + dz * (run + 0.75),
        t + 0.6,
        p.y + 0.01,
      )
      const cost = run + (lower !== undefined ? 5 : 0) + (blocked ? 18 : 0) - 0.45 * (dx * p.dx + dz * p.dz)
      if (cost < best) {
        best = cost
        x = dx
        z = dz
      }
    }
    if (best > 4 && beat % 3 !== 0 && s.level !== 'hard') {
      // In midfield use the approach direction; don't march every opponent to the rim.
      x = p.dx
      z = p.dz
      pace = 0.23
    } else pace = best < 1.6 ? 0.04 : 0.74
    input.push = p.gripStep > Math.floor(hz * (best < 4 ? 0.76 : beat % 2 ? 1.13 : 0.92))
  } else if (!floor(p.x, p.z, t + 1.6, s.round)) {
    const safe = layout(s.round)
      .filter((tile) => tile.at > t + 2)
      .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]
    x = safe.x - p.x
    z = safe.z - p.z
    pace = 1
  } else {
    const q = s.players
      .filter((v) => v.alive && v !== p && v.y >= -1.4 && !v.climb)
      .sort((a, b) => dist(p, a) - dist(p, b))[0]
    if (!q) return input
    x = q.x - p.x
    z = q.z - p.z
    const range = Math.hypot(x, z)
    if (p.y > 0.65 && p.vy < 2 && range < 2.45 && beat % 3 !== 0) input.push = true
    if (
      p.dodgeCD <= 0 &&
      p.y === 0 &&
      range < 1.9 &&
      beat % (s.level === 'easy' ? 9 : s.level === 'hard' ? 4 : 6) === 2 &&
      q.cd <= 0
    ) {
      input.dodge = true
      if (p.id % 2 === 1) return input
      const sign = beat % 4 === 2 ? 1 : -1
      input.x = (-z * sign) / (range || 1)
      input.z = (x * sign) / (range || 1)
      if (floor(p.x + input.x * 3, p.z + input.z * 3, t + 0.6, s.round)) return input
      input.x = input.z = 0
      input.dodge = false
    }
    if (range < 1.6 && p.y < 0.65) {
      // Stagger the short attacking windows so a group leaves openings to counter.
      const recovering = (t + 0.42 * p.id) % 1.55 < 1.1
      input.grab = q.hang > 0 || (!recovering && beat % 3 === 1)
      input.push = !recovering && !input.grab
      pace = recovering ? 0.17 : 0.48
    } else if (range > 2.2) {
      const side = Math.sin(t * 1.8 + p.id * 2) * 0.38
      x += side * (q.z - p.z)
      z -= side * (q.x - p.x)
    }
  }
  const len = Math.hypot(x, z) || 1
  input.x = (x / len) * pace
  input.z = (z / len) * pace
  if (!held && !floor(p.x + (x / len) * 0.8, p.z + (z / len) * 0.8, t + 0.2, s.round)) {
    input.jump = floor(p.x + (x / len) * 3.9, p.z + (z / len) * 3.9, t + 0.7, s.round)
    if (!input.jump) {
      input.x = -p.x / 10
      input.z = -p.z / 10
    }
  }
  return input
}

const botRoutes = new WeakMap<Player, { round: number; until: number; path: ReturnType<typeof routeTo> }>()

function chaseAcrossMap(p: Player, s: State, input: Input) {
  const id = s.mapId
  if (id === 'baustellendach') return input
  const q = s.players
    .filter((other) => other !== p && other.alive && !other.climb)
    .sort((a, b) => dist(p, a) + Math.abs(a.y - p.y) - dist(p, b) - Math.abs(b.y - p.y))[0]
  if (!q) return input
  const range = dist(p, q)
  const inReach =
    range < 1.65 &&
    Math.abs(p.y - q.y) < 0.9 &&
    !coverBetween(coversFor(id), p.x, p.z, q.x, q.z, (p.y + q.y) / 2 + 0.8)
  let x = q.x - p.x
  let z = q.z - p.z
  let pace = s.level === 'easy' ? 0.76 : 0.83
  if (inReach) {
    const beat = (s.time + 0.41 * p.id) % 1.55
    if (
      q.cd <= 0 &&
      p.dodgeCD <= 0 &&
      beat < (s.level === 'hard' ? 0.48 : s.level === 'easy' ? 0.06 : 0.22)
    ) {
      input.dodge = true
      return input
    }
    input.push = beat > (s.level === 'hard' ? 1.06 : 1.16)
    input.grab = q.hang > 0 || (beat > 0.96 && !input.push)
    pace = 0.22
  } else {
    let route = botRoutes.get(p)
    if (!route || route.round !== s.round || route.until <= s.time) {
      const elevated =
        (id === 'werft' || id === 'parkdeck') && p.id % 2 === 1 && s.time < (id === 'parkdeck' ? 3.45 : 5)
      const upcoming = surfacesFor(id, s.round).some(
        (tile) =>
          tile.at > s.time &&
          tile.at < s.time + 1.85 &&
          inside(tile, p.x, p.z) &&
          Math.abs(p.y - tile.y) < 0.2,
      )
      const pulse = pulseAt(s.round, s.time, id)
      const refuge = id === 'radar' && pulse && pulse.age < 0.5 && p.id !== 2
      const centre = { x: 0, z: 0, y: 0 }
      const flank = id === 'radar' ? 4.8 : id === 'parkdeck' ? 5.4 : 7
      const wide = {
        x: Math.sign(p.x || 1) * (id === 'parkdeck' ? 8.4 : flank),
        z: Math.sign(p.z || 1) * flank,
        y: 0,
      }
      const goal = upcoming
        ? centre
        : refuge
          ? { x: Math.sign(p.x || 1) * 4, z: Math.sign(p.z || 1) * 4, y: 0 }
          : (plans.get(p)?.detour ?? 0) > s.time
            ? wide
            : elevated
              ? {
                  x: id === 'werft' ? 0 : Math.sign(p.x || 1) * 2.5,
                  z: id === 'werft' ? 0 : Math.sign(p.z) * 3,
                  y: 4,
                }
              : s.time < 2.1
                ? p.id === 1
                  ? centre
                  : p.id === 2
                    ? wide
                    : p.id === 3
                      ? { x: p.x, z: 0, y: 0 }
                      : q
                : s.time < 3.6 && p.id === 3
                  ? wide
                  : q
      route = {
        round: s.round,
        until: s.time + 0.28,
        path: routeTo(id, s.time + (upcoming ? 1.85 : 0), p, goal),
      }
      botRoutes.set(p, route)
    }
    while (route.path.length > 1 && dist(p, route.path[0]) < 0.22) route.path.shift()
    const next = route.path[0]
    if (!next) return input
    x = next.x - p.x
    z = next.z - p.z
    pace = Math.min(pace, Math.hypot(x, z) * (s.level === 'easy' ? 1.55 : 1.9))
  }
  const length = Math.hypot(x, z) || 1
  input.x = (x / length) * pace
  input.z = (z / length) * pace
  return input
}
function processActions(s: State, live: Player[], inputs: Map<number, Input>) {
  type Contact = { p: Player; q: Player }
  const attempts: Contact[] = [],
    pushes: Contact[] = []
  const priority = (a: Contact, b: Contact) =>
    dist(a.p, a.q) - dist(b.p, b.q) || ((a.p.id + s.round) % 4) - ((b.p.id + s.round) % 4)
  for (const p of live) {
    const a = inputs.get(p.id)!
    if (!a.grab) p.lock = false
    if (p.hang > 0 || p.climb > 0 || p.stun > 0 || p.held >= 0 || p.parry > 0 || p.dash > 0 || p.slam)
      continue
    const facing = a.pushDirection ?? a
    const d = Math.hypot(facing.x, facing.z)
    if (d > 0.01 && !(p.holding >= 0 && live.some((v) => v.id === p.holding && v.hang > 0))) {
      p.dx = facing.x / d
      p.dz = facing.z / d
    }
    if (p.holding >= 0) {
      const q = live.find((v) => v.id === p.holding)
      // F and the following E release may arrive before the same 60 Hz step.
      const releasedAfterThrow =
        a.push && a.grabbedAtPush && p.gripStep + 1 >= gripSteps.throw && q && !q.hang
      if (!q || (!a.grab && !releasedAfterThrow) || p.y < 0) {
        release(s, p)
        continue
      }
      q.gripStep = ++p.gripStep
      q.grip = p.grip = p.gripStep / hz
      if (q.hang > 0) {
        if (a.x * p.dx + a.z * p.dz < -0.3) p.pull += dt
        if (p.pull >= timing.pull && beginClimb(q, s, p)) {
          release(s, p)
          q.hang = 0
        }
        continue
      }
      const b = inputs.get(q.id)!
      if (b.jump && !q.tried) {
        q.tried = true
        if (canEscape(p.gripStep)) {
          release(s, p)
          q.guard = 0.8
          b.jump = false
          act(q, 'free')
          continue
        }
      }
      if (p.gripStep >= gripSteps.release) {
        release(s, p)
        continue
      }
      p.throwBuffer = a.push ? timing.buffer : Math.max(0, p.throwBuffer - dt)
      if (p.throwBuffer > 0 && p.gripStep >= gripSteps.throw) {
        const charge = p.gripStep
        if (!offsetPlayer(s, q, p.x + 0.86 * p.dx, p.z + 0.86 * p.dz)) {
          release(s, p)
          continue
        }
        release(s, p)
        strike(p, q, true, charge)
      }
      continue
    }
    if (p.cd > 0 || p.y < 0) continue
    if (a.push) {
      const lower = groundHeight(s.mapId, s.round, p.x, p.z, s.time, p.y + 0.008) ?? 0
      if (p.y - lower > 0.32 && p.slamCD <= 0) {
        p.slam = true
        p.slamCD = slamCooldown
        p.vy = -14
        p.vx *= 0.48
        p.vz *= 0.48
        act(p, 'dive')
        continue
      }
      const q = target(s, p, 1.92)
      if (q) pushes.push({ p, q })
      else {
        p.cd = 0.35
        act(p, 'miss')
      }
    } else if (a.grab && !p.lock) {
      const q = target(s, p)
      if (q) attempts.push({ p, q })
    }
  }
  // Resolve simultaneous opposing shoves as a clash, regardless of room order.
  for (const { p, q } of pushes) {
    if (p.stun > 0 || q.stun > 0 || !pushes.some((other) => other.p === q && other.q === p)) continue
    launch(p, p.x - q.x, p.z - q.z, 6.8, 2.55, 0.24, q.id, 'clash')
    launch(q, q.x - p.x, q.z - p.z, 6.8, 2.55, 0.24, p.id, 'clash')
  }
  for (const { p, q } of pushes.sort(priority)) {
    if (p.stun <= 0 && q.guard <= 0) strike(p, q, false)
  }
  for (const { p, q } of attempts.sort(priority)) {
    if (q.guard > 0) continue
    if ([p, q].some((v) => v.holding >= 0 || v.held >= 0 || v.stun > 0)) continue
    if (reflect(p, q)) continue
    p.lock = true
    p.holding = q.id
    q.held = p.id
    q.slam = false
    q.tried = false
    q.groundGrace = q.jumpBuffer = 0
    p.gripStep = q.gripStep = p.grip = q.grip = 0
    act(p, 'grab')
    if (q.hang > 0) {
      offsetPlayer(s, p, p.x + p.dx * 0.4, p.z + p.dz * 0.4)
    }
  }
}
function offsetPlayer(s: State, p: Player, x: number, z: number) {
  if (
    hitsCover(coversFor(s.mapId), x, z, p.y) ||
    coverBetween(coversFor(s.mapId), p.x, p.z, x, z, p.y + 0.74)
  )
    return false
  p.x = x
  p.z = z
  return true
}

// Spectators may join the next round, never an existing countdown or duel.
export function eligible(s: State, p: Player) {
  return s.phase === 'score' || p.alive
}
export function needsOpponent(s: State) {
  return (
    !s.training &&
    (s.phase === 'score' || s.phase === 'count' || s.phase === 'play') &&
    s.players.filter((p) => p.online && eligible(s, p)).length < 2
  )
}
export function tick(s: State, controls: Map<number, Input>) {
  if (s.phase === 'lobby' || s.phase === 'end') return
  if (s.pause !== undefined || needsOpponent(s)) return
  if (s.phase === 'count' || s.phase === 'score') {
    s.wait -= dt
    if (s.wait <= 0) {
      if (s.phase === 'score') resetRound(s)
      else s.phase = 'play'
    }
    return
  }
  const live = s.players.filter((p) => p.alive)
  s.time = Math.round((s.time + dt) * hz) / hz
  const inputs = new Map<number, Input>()
  for (const p of live) {
    inputs.set(p.id, p.bot ? botInput(p, s) : { ...(controls.get(p.id) ?? empty()) })
    p.dash = Math.max(0, p.dash - dt)
    p.parry = Math.max(0, p.parry - dt)
    p.dodgeCD = Math.max(0, p.dodgeCD - dt)
    p.slamCD = Math.max(0, p.slamCD - dt)
    p.follow = Math.max(0, p.follow - dt)
    p.blame = Math.max(0, p.blame - dt)
    p.cd -= dt
    p.guard -= dt
    p.stun -= dt
    p.flash -= dt
  }
  for (const p of live) defense(p, inputs.get(p.id)!, s)
  processActions(s, live, inputs)
  hazards(s, live)
  for (const p of live) {
    const { x, y, z } = p
    move(p, inputs.get(p.id)!, s)
    if (s.mapId === 'frachtkai' && y >= waterLevel && p.y < waterLevel) {
      const f = (waterLevel - y) / (p.y - y)
      react(s, p, 'splash', x + (p.x - x) * f, z + (p.z - z) * f, p.vx, p.vz)
    }
  }
  for (const p of live) if (p.slam && isGrounded(s.mapId, s.round, p, s.time)) groundSlam(p, live, s)
  for (const p of live) {
    if (p.holding >= 0) {
      const q = live.find((v) => v.id === p.holding)!
      if (!q || (!q.hang && blockedContact(s, p, q))) {
        release(s, p)
        continue
      }
      if (q.hang > 0 && dist(p, q) > 1.95) {
        release(s, p)
        continue
      }
      if (q.hang <= 0) {
        q.y = p.y + 0.16
        const base = groundHeight(s.mapId, s.round, p.x + p.dx * 0.86, p.z + p.dz * 0.86, s.time, p.y + 1)
        if (base !== undefined) q.y = Math.max(q.y, base)
        if (!offsetPlayer(s, q, p.x + p.dx * 0.86, p.z + p.dz * 0.86)) {
          release(s, p)
          continue
        }
        q.vx = q.vy = q.vz = 0
      }
    }
  }
  for (let i = 0; i < live.length; i++)
    for (const q of live.slice(i + 1)) {
      const p = live[i],
        d = dist(p, q)
      if (p.dash > 0 || q.dash > 0) continue
      if (d < 1.08 && Math.abs(p.y - q.y) < 1.5 && p.y >= 0 && q.y >= 0 && !blockedContact(s, p, q)) {
        domino(p, q)
        domino(q, p)
      }
      if (d >= 0.84 || Math.abs(q.y - p.y) > 0.95 || p.y < 0 || q.y < 0 || p.held >= 0 || q.held >= 0)
        continue
      const k = (0.84 - d) * 0.5,
        dx = d ? (q.x - p.x) / d : 1,
        dz = d ? (q.z - p.z) / d : 0
      offsetPlayer(s, p, p.x - dx * k, p.z - dz * k)
      offsetPlayer(s, q, q.x + dx * k, q.z + dz * k)
    }
  for (const p of live)
    if (p.y < waterLevel) {
      const by = s.players.find((v) => v.id === p.hitBy)
      if (by && p.blame > 0) by.kos++
      p.alive = false
      release(s, p)
      act(p, 'out')
    }
  const left = live.filter((p) => p.alive)
  if (left.length <= 1 || s.time >= duration) {
    const win = left.length === 1 ? left[0] : undefined
    s.winner = win?.id ?? -1
    if (win) win.score++
    const participants = s.players.filter((p) => p.participant)
    const saved = [...participants].sort((a, b) => b.grabs - a.grabs)[0]
    const best = [...participants].sort((a, b) => b.kos - a.kos)[0]
    const fallen = live.find((p) => !p.alive)
    s.highlight = best?.kos
      ? best.name + ' hat ' + best.kos + (best.kos === 1 ? ' Person' : ' Personen') + ' vom Dach befördert.'
      : saved?.grabs
        ? saved.name + ' hat sich ' + saved.grabs + '× hochgezogen.'
        : fallen
          ? fallen.name + ' verlor nach ' + Math.ceil(s.time) + ' s den Halt.'
          : 'Nach ' + Math.ceil(s.time) + ' s waren noch ' + left.length + ' oben.'
    s.result = Object.freeze({
      winner: s.winner,
      highlight: s.highlight,
      players: Object.freeze(participants.map(({ id, name, score }) => Object.freeze({ id, name, score }))),
    })
    s.phase = win && win.score >= 3 ? 'end' : 'score'
    s.wait = 3.5
  }
}
