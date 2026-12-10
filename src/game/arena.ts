export const colors = ['#21dece', '#ff712e', '#fff1cf', '#bd8aff']
export const names = ['Mika', 'Juno', 'Bo', 'Lou']
export const waves = [15, 25, 35, 45, 75, 85]
export const tiles = [1, 2, 3, 4, 1, 4, 5, 6, 5, 2, 3, 6, 0, 6, 3, 2, 5, 6, 5, 4, 1, 4, 3, 2, 1].map(
  (wave, i) => ({
    x: (i % 5) * 4 - 8,
    z: Math.floor(i / 5) * 4 - 8,
    at: waves[wave - 1] ?? Infinity,
  }),
)
export const dt = 1 / 60
export const escapeStart = 0.25,
  escapeEnd = 0.55,
  throwReady = 0.6
export const gravity = 24
export const empty = () => ({ x: 0, z: 0, jump: false, push: false, grab: false })
export type Input = ReturnType<typeof empty> & { grabbedAtPush?: boolean; grabbedAtJump?: boolean }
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
export const floor = (x: number, z: number, t: number) =>
  Math.abs(x) < 10 &&
  Math.abs(z) < 10 &&
  tiles[Math.floor((z + 10) / 4) * 5 + Math.floor((x + 10) / 4)].at > t
const clamp = (v: number, l: number, h: number) => Math.min(h, Math.max(v, l))
const dist = (p: Player, q: Player) => Math.hypot(p.x - q.x, p.z - q.z)
export function target(s: State, p: Player, r = 1.4) {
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
        (q.x - p.x) * p.dx + (q.z - p.z) * p.dz >= dist(p, q) * 0.7,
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
    q.grip = q.pull = 0
    q.cd = Math.max(q.cd, 0.2)
  }
  p.held = p.holding = -1
  p.grip = p.pull = 0
  p.throwBuffer = 0
  p.cd = Math.max(p.cd, 0.2)
}
function strike(p: Player, q: Player, throwing: boolean) {
  act(p, throwing ? 'throw' : 'push')
  act(q, 'hit')
  q.vx = p.dx * (throwing ? 8 : 7)
  q.vz = p.dz * (throwing ? 8 : 7)
  q.vy = throwing ? 4.3 : 2.2
  q.hang = 0
  q.groundGrace = q.jumpBuffer = 0
  q.stun = throwing ? 0.46 : 0.24
  q.guard = q.stun + 0.8
  p.cd = 0.52
}
function catchEdge(p: Player, t: number) {
  let best = 0.72,
    ex = 0,
    ez = 0
  for (const a of tiles) {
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
  if (best === 0.72) return
  p.dx = (ex - p.x) / best
  p.dz = (ez - p.z) / best
  p.edgeX = ex
  p.edgeZ = ez
  p.x = ex - p.dx * 0.31
  p.z = ez - p.dz * 0.31
  p.hang = 2
  p.groundGrace = p.jumpBuffer = 0
  p.y = -1.32
  p.vx = p.vy = p.vz = p.stun = 0
  act(p, 'catch')
}
function move(p: Player, input: Input, s: State) {
  const t = s.time
  if (p.climb > 0) {
    p.climb = Math.max(0, p.climb - dt)
    const progress = 1 - p.climb / 0.45
    const over = clamp((progress - 0.32) / 0.68, 0, 1)
    const reach = -0.31 + 0.86 * over * over * (3 - 2 * over)
    p.x = p.edgeX + p.dx * reach
    p.z = p.edgeZ + p.dz * reach
    p.y = -1.32 * Math.max(0, p.climb / 0.45)
    if (!floor(p.edgeX, p.edgeZ, t)) {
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
    if (p.hang <= 0 || !floor(p.edgeX, p.edgeZ, t) || (letGo && p.held < 0)) {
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
  const on = p.y === 0 && p.vy === 0 && floor(p.x, p.z, t)
  p.groundGrace = on && p.stun <= 0 ? 0.09 : Math.max(0, p.groundGrace - dt)
  p.jumpBuffer = input.jump && p.stun <= 0 && p.holding < 0 ? 0.12 : Math.max(0, p.jumpBuffer - dt)
  if (p.stun <= 0) {
    const f = p.holding >= 0 ? 3.15 : 6.5,
      steering = Math.hypot(input.x, input.z) > 0.01,
      reversing = p.vx * input.x + p.vz * input.z < -0.5,
      a = on ? (reversing ? 0.42 : steering ? 0.32 : 0.28) : steering ? 0.07 : 0.025
    p.vx += (input.x * f - p.vx) * a
    p.vz += (input.z * f - p.vz) * a
    if (p.groundGrace > 0 && p.jumpBuffer > 0 && p.holding < 0) {
      p.vy = 8.35
      p.y = Math.max(0, p.y)
      p.groundGrace = p.jumpBuffer = 0
      act(p, 'jump')
    }
  }
  if (t < 55 && t >= 8 && Math.round(t * 60) % 480 === 0 && on && Math.hypot(p.x - 4, p.z) < 1.43) {
    p.vy = 10.5
    p.groundGrace = p.jumpBuffer = 0
    act(p, 'vent')
  }
  p.x += p.vx * dt
  p.z += p.vz * dt
  const prev = p.y
  p.vy -= gravity * dt
  p.y += p.vy * dt
  const under = floor(p.x, p.z, t)
  if (prev >= 0 && p.y <= 0 && under) {
    p.y = p.vy = 0
    if (t < 75 && Math.hypot(p.x + 4, p.z) < 1.35) {
      p.vy = 12.2
      p.groundGrace = p.jumpBuffer = 0
      act(p, 'spring')
    }
  } else if (!under && input.grab && p.y < 0 && p.y >= -0.6 && p.vy < 0 && p.holding < 0) catchEdge(p, t)
}
function ai(p: Player, s: State): Input {
  const input = empty(),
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
      while (run < 21 && floor(p.x + dx * run, p.z + dz * run, t + 0.5)) run += 0.5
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
    input.push = p.grip > (best < 4 ? 0.76 : 0.92)
  } else if (!floor(p.x, p.z, t + 1.6)) {
    const safe = tiles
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
    if (range < 1.6) {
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
  if (!held && !floor(p.x + (x / len) * 0.8, p.z + (z / len) * 0.8, t + 0.2)) {
    input.jump = floor(p.x + (x / len) * 3.9, p.z + (z / len) * 3.9, t + 0.7)
    if (!input.jump) {
      input.x = -p.x / 10
      input.z = -p.z / 10
    }
  }
  return input
}
function processActions(s: State, live: Player[], inputs: Map<number, Input>) {
  const attempts: { p: Player; q: Player }[] = []
  for (const p of live) {
    const a = inputs.get(p.id)!
    if (!a.grab) p.lock = false
    if (p.hang > 0 || p.climb > 0 || p.stun > 0 || p.held >= 0) continue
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
        release(s, p)
        strike(p, q, true)
      }
      continue
    }
    if (s.time < 2 || p.cd > 0 || p.y < 0) continue
    if (a.push) {
      const q = target(s, p, 1.65)
      if (q) strike(p, q, false)
      else {
        p.cd = 0.35
        act(p, 'push')
      }
    } else if (a.grab && !p.lock) {
      const q = target(s, p)
      if (q) attempts.push({ p, q })
    }
  }
  attempts.sort(
    (a, b) => dist(a.p, a.q) - dist(b.p, b.q) || ((a.p.id + s.round) % 4) - ((b.p.id + s.round) % 4),
  )
  for (const { p, q } of attempts) {
    if ([p, q].some((v) => v.holding >= 0 || v.held >= 0 || v.stun > 0)) continue
    p.lock = true
    p.holding = q.id
    q.held = p.id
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
    p.cd -= dt
    p.guard -= dt
    p.stun -= dt
    p.flash -= dt
  }
  processActions(s, live, inputs)
  for (const p of live) move(p, inputs.get(p.id)!, s)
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
      p.alive = false
      release(s, p)
      act(p, 'out')
    }
  const left = live.filter((p) => p.alive)
  if (left.length <= 1 || s.time >= 90) {
    const win = left.length === 1 ? left[0] : undefined
    s.winner = win?.id ?? -1
    if (win) win.score++
    const saved = [...s.players].sort((a, b) => b.grabs - a.grabs)[0]
    s.highlight = saved?.grabs
      ? saved.name + ' hat sich ' + saved.grabs + '× hochgezogen.'
      : 'Rundendauer: ' + Math.ceil(s.time) + ' s'
    s.phase = win && win.score >= 3 ? 'end' : 'score'
    s.wait = 5
  }
}
