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
export const empty = () => ({ x: 0, z: 0, jump: false, push: false, grab: false })
export type Input = ReturnType<typeof empty>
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
  p.cd = Math.max(p.cd, 0.2)
}
function strike(p: Player, q: Player, throwing: boolean) {
  act(p, throwing ? 'throw' : 'push')
  act(q, 'hit')
  q.vx = p.dx * (throwing ? 8 : 7)
  q.vz = p.dz * (throwing ? 8 : 7)
  q.vy = throwing ? 4.3 : 2.2
  q.hang = 0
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
  p.y = -1.32
  p.vx = p.vy = p.vz = p.stun = 0
  act(p, 'catch')
}
function move(p: Player, input: Input, s: State) {
  const t = s.time
  if (p.climb > 0) {
    p.climb -= dt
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
    if (p.hang <= 0 || !floor(p.edgeX, p.edgeZ, t) || (!input.grab && p.held < 0)) {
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
  if (p.stun <= 0) {
    const f = p.holding >= 0 ? 3.15 : 6.5,
      a = on ? 0.38 : 0.065
    p.vx += (input.x * f - p.vx) * a
    p.vz += (input.z * f - p.vz) * a
    if (on && input.jump && p.holding < 0) {
      p.vy = 8.35
      act(p, 'jump')
    }
  }
  if (t < 55 && t >= 8 && t % 8 < dt && on && Math.hypot(p.x - 4, p.z) < 1.43) {
    p.vy = 10.5
    act(p, 'vent')
  }
  p.x += p.vx * dt
  p.z += p.vz * dt
  const prev = p.y
  p.vy -= 24 * dt
  p.y += p.vy * dt
  const under = floor(p.x, p.z, t)
  if (prev >= 0 && p.y <= 0 && under) {
    p.y = p.vy = 0
    if (t < 75 && Math.hypot(p.x + 4, p.z) < 1.35) {
      p.vy = 12.2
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
  const q = s.players.filter((v) => v.alive && v !== p).sort((a, b) => dist(p, a) - dist(p, b))[0]
  if (!q) return input
  const beat = Math.floor(t * 2 + p.id * 1.4)
  const risk = !floor(p.x, p.z, t + 1.8) || p.y < 0
  let x = risk ? -p.x : q.x - p.x,
    z = risk ? -p.z : q.z - p.z
  if (p.holding >= 0) {
    x = p.x
    z = p.z
    input.grab = true
    input.push = p.grip > 0.68
  } else if (!risk) {
    if (dist(p, q) < 1.48 && beat % 3 !== 0) {
      input.grab = beat % 3 === 1
      input.push = !input.grab
    }
    if (dist(p, q) > 2) {
      x += Math.sin(t * 1.7 + p.id * 2) * 1.6
      z += Math.cos(t + p.id) * 1.4
    }
  }
  if (p.y < 0) input.grab = true
  input.jump =
    p.held >= 0
      ? p.grip > 0.34 && beat % 4 === 0
      : !floor(p.x + x * 0.14, p.z + z * 0.14, t) && beat % 2 === 0
  const len = Math.hypot(x, z) || 1,
    pace = p.holding >= 0 ? 0.25 : beat % 4 === 0 ? 0.25 : 0.79
  input.x = (x / len) * pace
  input.z = (z / len) * pace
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
      if (!q || !a.grab || p.y < 0) {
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
        if (p.grip >= 0.25 && p.grip <= 0.55) {
          release(s, p)
          q.guard = 0.8
          act(q, 'free')
          continue
        }
      }
      if (p.grip >= 1.5) {
        release(s, p)
        continue
      }
      if (a.push && p.grip >= 0.6) {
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
    inputs.set(p.id, p.bot ? ai(p, s) : (controls.get(p.id) ?? empty()))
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
