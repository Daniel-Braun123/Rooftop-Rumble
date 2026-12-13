export const colors = ['#21dece', '#ff712e', '#fff1cf', '#bd8aff']
export const names = ['Mika', 'Juno', 'Bo', 'Lou']
import { waves, layout, mode, floor, pulseAt, duration } from './rounds.ts'
export { floor, waves }
export const tiles = layout(1)
export const dt = 1 / 60
export const escapeStart = 0.25,
  escapeEnd = 0.55,
  throwReady = 0.6
export const empty = () => ({ x: 0, z: 0, jump: false, push: false, grab: false })
export type Input = ReturnType<typeof empty> & {
  dodge?: boolean
  grabbedAtPush?: boolean
  grabbedAtJump?: boolean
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
    edgeX: 0,
    edgeZ: 0,
    holding: -1,
    held: -1,
    grip: 0,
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
    kos: 0,
    groundGrace: 0,
    jumpBuffer: 0,
    throwBuffer: 0,
  }
}
export type Player = ReturnType<typeof player>
export type State = {
  code: string
  host: number
  phase: 'lobby' | 'count' | 'play' | 'score' | 'end'
  time: number
  wait: number
  round: number
  players: Player[]
  winner: number
  training: boolean
  highlight: string
}
export const room = (code: string, host: number, training = false): State => ({
  code,
  host,
  phase: 'lobby',
  time: 0,
  wait: 0,
  round: 0,
  players: [],
  winner: -1,
  training,
  highlight: '',
})
const clamp = (v: number, l: number, h: number) => Math.min(h, Math.max(v, l))
const dist = (p: Player, q: Player) => Math.hypot(p.x - q.x, p.z - q.z)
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
        (q.x - p.x) * p.dx + (q.z - p.z) * p.dz >= dist(p, q) * 0.46,
    )
    .sort((a, b) => dist(p, a) - dist(p, b))[0]
}
function act(p: Player, name: string) {
  p.action = name
  p.flash = 0.27
}
export function resetRound(s: State) {
  s.round++
  s.wait = 3
  s.phase = 'count'
  s.time = 0
  s.winner = -1
  s.highlight = ''
  const spawn = [
    [-4, -4],
    [4, -4],
    [4, 4],
    [-4, 4],
  ]
  s.players.forEach((p, i) => {
    const [x, z] = spawn[((s.players.length === 2 ? i * 2 : i) + s.round - 1) % 4]
    Object.assign(p, player(p.id, p.name, p.bot), {
      online: p.online,
      score: p.score,
      alive: p.online,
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
    q.grip = q.pull = q.throwBuffer = 0
    q.cd = Math.max(q.cd, 0.2)
  }
  p.held = p.holding = -1
  p.grip = p.pull = 0
  p.throwBuffer = 0
  p.cd = Math.max(p.cd, 0.2)
}
export const dashCooldown = 1.8
export const slamCooldown = 2.3
export const heavyReady = 1.04
export const slamRadius = 3.15
// Resolve defense before attacks so a simultaneous parry never depends on seat order.
function defense(p: Player, a: Input) {
  if (
    !a.dodge ||
    p.dodgeCD > 0 ||
    p.stun > 0 ||
    p.holding >= 0 ||
    p.held >= 0 ||
    p.slam ||
    p.hang > 0 ||
    p.climb > 0 ||
    p.y !== 0
  )
    return
  p.dodgeCD = dashCooldown
  const n = Math.hypot(a.x, a.z)
  if (n > 0.1) {
    p.dx = a.x / n
    p.dz = a.z / n
    p.dash = 0.175
    p.guard = Math.max(p.guard, 0.22)
    p.vx = p.dx * 13.5
    p.vz = p.dz * 13.5
    act(p, 'dash')
  } else {
    p.parry = 0.29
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
  const heavy = charge >= heavyReady
  const combo = !throwing && p.follow > 0 && p.comboTarget === q.id
  const force = throwing ? (heavy ? 12.1 : 9.45) : combo ? 10.9 : 8.35
  const duration = throwing ? (heavy ? 0.62 : 0.51) : combo ? 0.42 : 0.255
  act(p, throwing ? (heavy ? 'power' : 'throw') : combo ? 'combo' : 'push')
  if (!throwing) {
    p.follow = combo ? 0 : 1.48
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
function groundSlam(p: Player, live: Player[]) {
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
      q.y < 0 ||
      q.y > 0.65 ||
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
  const wave = pulseAt(s.round, s.time)
  if (!wave || wave.age < 0) return
  for (const p of live) {
    if (p.lastWave === wave.at || Math.abs(Math.hypot(p.x, p.z) - wave.radius) > 0.39) continue
    p.lastWave = wave.at
    if (p.y > 0.4 || p.y < 0 || p.guard > 0 || p.parry > 0 || p.climb > 0) continue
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
function catchEdge(p: Player, t: number, round: number) {
  let best = 0.96,
    ex = 0,
    ez = 0
  for (const a of layout(round)) {
    if (a.at <= t) continue
    const x = clamp(p.x, a.x - 1.98, a.x + 1.98),
      z = clamp(p.z, a.z - 1.98, a.z + 1.98)
    const d = Math.hypot(x - p.x, z - p.z)
    if (d < best && d > 0.001) {
      best = d
      ex = x
      ez = z
    }
  }
  if (best === 0.96) return
  p.dx = (ex - p.x) / best
  p.dz = (ez - p.z) / best
  p.edgeX = ex
  p.edgeZ = ez
  p.x = ex - p.dx * 0.31
  p.z = ez - p.dz * 0.31
  p.hang = 2
  p.slam = false
  p.dash = 0
  p.chain = false
  p.groundGrace = p.jumpBuffer = 0
  p.y = -1.32
  p.vx = p.vy = p.vz = p.stun = 0
  act(p, 'catch')
}
function move(p: Player, input: Input, s: State) {
  const t = s.time
  const rules = mode(s.round)
  if (p.climb > 0) {
    p.climb = Math.max(0, p.climb - dt)
    const progress = 1 - p.climb / 0.45
    const over = clamp((progress - 0.32) / 0.68, 0, 1)
    const reach = -0.31 + 0.86 * over * over * (3 - 2 * over)
    p.x = p.edgeX + p.dx * reach
    p.z = p.edgeZ + p.dz * reach
    p.y = -1.32 * Math.max(0, p.climb / 0.45)
    if (!floor(p.edgeX, p.edgeZ, t, s.round)) {
      p.climb = 0
      p.vy = -2
      return
    }
    if (p.climb <= 0) {
      p.x = p.edgeX + p.dx * 0.55
      p.z = p.edgeZ + p.dz * 0.55
      p.y = p.vy = 0
      p.guard = 0.45
      p.grabs++
      act(p, 'save')
    }
    return
  }
  if (p.hang > 0) {
    p.hang -= dt
    const letGo = !input.grab && !(input.jump && input.grabbedAtJump)
    if (p.hang <= 0 || !floor(p.edgeX, p.edgeZ, t, s.round) || (letGo && p.held < 0)) {
      const helper = s.players.find((q) => q.id === p.held)
      if (helper) {
        helper.x = p.x
        helper.z = p.z
        helper.y = -1
        helper.vy = -3
        release(s, p)
      }
      p.hang = 0
      p.vy = -2
    } else if (input.jump && p.held < 0) {
      p.climb = 0.45
      p.hang = 0
    }
    return
  }
  if (p.held >= 0) return
  const on = p.y === 0 && p.vy === 0 && floor(p.x, p.z, t, s.round)
  p.groundGrace = on && p.stun <= 0 ? 0.09 : Math.max(0, p.groundGrace - dt)
  p.jumpBuffer = input.jump && p.stun <= 0 && p.holding < 0 ? 0.12 : Math.max(0, p.jumpBuffer - dt)
  if (p.stun <= 0 && p.dash <= 0 && p.parry <= 0 && !p.slam) {
    const f = p.holding >= 0 ? 3.15 : 6.5,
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
  p.x += p.vx * dt
  p.z += p.vz * dt
  const prev = p.y
  p.vy -= rules.gravity * dt
  p.y += p.vy * dt
  const under = floor(p.x, p.z, t, s.round)
  if (prev >= 0 && p.y <= 0 && under) {
    p.y = p.vy = 0
    if (!p.slam && t < waves[4] && Math.hypot(p.x + 4, p.z) < 1.35) {
      p.vy = 12.2
      p.groundGrace = p.jumpBuffer = 0
      act(p, 'spring')
    }
  } else if (!under && input.grab && p.y < 0 && p.y >= -0.83 && p.vy < 0 && p.holding < 0)
    catchEdge(p, t, s.round)
}
function ai(p: Player, s: State): Input {
  const input: Input = empty(),
    t = s.time
  if (p.hang > 0) {
    input.grab = true
    input.jump = p.hang < 1.35
    return input
  }
  if (p.held >= 0) {
    input.jump = p.grip > 0.33 + 0.03 * p.id && (Math.floor(t) + p.id + s.round) % 3 === 0
    return input
  }
  if (p.y < 0) {
    input.grab = true
    return input
  }
  const wave = pulseAt(s.round, t)
  if (wave && p.y === 0 && p.holding < 0 && p.lastWave !== wave.at && p.id !== s.round % 4) {
    const until = Math.hypot(p.x, p.z) / 6 - wave.age
    if (until > 0.17 && until < 0.34) input.jump = true
  }
  const held = s.players.find((q) => q.id === p.holding)
  let x = 0,
    z = 0,
    pace = 0.84
  const beat = Math.floor(t / 1.6) + p.id + s.round
  if (!held && t < 2.4 + (p.id % 3) * 0.32) {
    const lane = [0, 4, 0, -4][p.id]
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
      while (run < 21 && floor(p.x + dx * run, p.z + dz * run, t + 0.5, s.round)) run += 0.5
      const cost = run - 0.45 * (dx * p.dx + dz * p.dz)
      if (cost < best) {
        best = cost
        x = dx
        z = dz
      }
    }
    if (best > 4 && beat % 3 !== 0) {
      // In midfield use the approach direction; don't march every opponent to the rim.
      x = p.dx
      z = p.dz
      pace = 0.23
    } else pace = best < 1.6 ? 0.04 : 0.74
    input.push = p.grip > (best < 4 ? 0.76 : beat % 2 ? 1.13 : 0.92)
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
    if (p.dodgeCD <= 0 && p.y === 0 && range < 1.9 && beat % 6 === 2 && q.cd <= 0) {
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
    if (
      Math.hypot(a.x, a.z) > 0.01 &&
      !(p.holding >= 0 && live.some((v) => v.id === p.holding && v.hang > 0))
    ) {
      const d = Math.hypot(a.x, a.z)
      p.dx = a.x / d
      p.dz = a.z / d
    }
    if (p.holding >= 0) {
      const q = live.find((v) => v.id === p.holding)
      // F and the following E release may arrive before the same 60 Hz step.
      const releasedAfterThrow = a.push && a.grabbedAtPush && p.grip + dt >= throwReady && q && !q.hang
      if (!q || (!a.grab && !releasedAfterThrow) || p.y < 0) {
        release(s, p)
        continue
      }
      q.grip = p.grip += dt
      if (q.hang > 0) {
        if (a.x * p.dx + a.z * p.dz < -0.3) p.pull += dt
        if (p.pull >= 0.7) {
          release(s, p)
          q.hang = 0
          q.climb = 0.45
        }
        continue
      }
      const b = inputs.get(q.id)!
      if (b.jump && !q.tried) {
        q.tried = true
        if (p.grip >= escapeStart && p.grip <= escapeEnd) {
          release(s, p)
          q.guard = 0.8
          b.jump = false
          act(q, 'free')
          continue
        }
      }
      if (p.grip >= 1.5) {
        release(s, p)
        continue
      }
      p.throwBuffer = a.push ? 0.12 : Math.max(0, p.throwBuffer - dt)
      if (p.throwBuffer > 0 && p.grip >= throwReady) {
        const charge = p.grip
        q.x = p.x + 0.86 * p.dx
        q.z = p.z + 0.86 * p.dz
        release(s, p)
        strike(p, q, true, charge)
      }
      continue
    }
    if (p.cd > 0 || p.y < 0) continue
    if (a.push) {
      if (p.y > 0.32 && p.slamCD <= 0) {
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
        act(p, 'push')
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
    p.grip = q.grip = 0
    act(p, 'grab')
    if (q.hang > 0) {
      p.x += p.dx * 0.4
      p.z += p.dz * 0.4
    }
  }
}
export function tick(s: State, controls: Map<number, Input>) {
  if (s.phase === 'lobby' || s.phase === 'end') return
  if (s.phase === 'count' || s.phase === 'score') {
    s.wait -= dt
    if (s.wait <= 0) {
      if (s.phase === 'score') resetRound(s)
      else s.phase = 'play'
    }
    return
  }
  const live = s.players.filter((p) => p.alive)
  s.time = Math.round((s.time + dt) * 60) / 60
  const inputs = new Map<number, Input>()
  for (const p of live) {
    inputs.set(p.id, p.bot ? ai(p, s) : { ...(controls.get(p.id) ?? empty()) })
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
  for (const p of live) defense(p, inputs.get(p.id)!)
  processActions(s, live, inputs)
  hazards(s, live)
  for (const p of live) move(p, inputs.get(p.id)!, s)
  for (const p of live) if (p.slam && p.y === 0 && p.vy === 0) groundSlam(p, live)
  for (const p of live) {
    if (p.holding >= 0) {
      const q = live.find((v) => v.id === p.holding)!
      if (q.hang <= 0) {
        q.x = p.x + p.dx * 0.86
        q.z = p.z + p.dz * 0.86
        q.y = p.y + 0.16
        q.vx = q.vy = q.vz = 0
      }
    }
  }
  for (let i = 0; i < live.length; i++)
    for (const q of live.slice(i + 1)) {
      const p = live[i],
        d = dist(p, q)
      if (p.dash > 0 || q.dash > 0) continue
      if (d < 1.08 && Math.abs(p.y - q.y) < 1.5 && p.y >= 0 && q.y >= 0) {
        domino(p, q)
        domino(q, p)
      }
      if (d >= 0.84 || Math.abs(q.y - p.y) > 0.95 || p.y < 0 || q.y < 0 || p.held >= 0 || q.held >= 0)
        continue
      const k = (0.84 - d) * 0.5,
        dx = d ? (q.x - p.x) / d : 1,
        dz = d ? (q.z - p.z) / d : 0
      p.x -= dx * k
      p.z -= dz * k
      q.x += dx * k
      q.z += dz * k
    }
  for (const p of live)
    if (p.y < -6) {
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
    const saved = [...s.players].sort((a, b) => b.grabs - a.grabs)[0]
    const best = [...s.players].sort((a, b) => b.kos - a.kos)[0]
    s.highlight = best?.kos
      ? best.name + ' hat ' + best.kos + (best.kos === 1 ? ' Person' : ' Personen') + ' vom Dach befördert.'
      : saved?.grabs
        ? saved.name + ' hat sich ' + saved.grabs + '× hochgezogen.'
        : 'Rundendauer: ' + Math.ceil(s.time) + ' s'
    s.phase = win && win.score >= 3 ? 'end' : 'score'
    s.wait = 3.5
  }
}
