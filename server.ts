import { encode } from './src/game/wire.ts'
import { eligible, needsOpponent } from './src/game/arena.ts'
import { mapIds } from './src/game/maps.ts'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { randomBytes, randomInt } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { WebSocketServer, WebSocket } from 'ws'
import { room, player, resetRound, empty, queueInput, release, tick, names, dt } from './src/game/arena.ts'
import type { State, Player, Input } from './src/game/arena.ts'

const dev = process.argv.includes('--dev'),
  port = Number(process.env.PORT || 5188)
const vite = dev
  ? await (await import('vite')).createServer({ server: { middlewareMode: true, hmr: false } })
  : null
const dir = resolve('dist')
const types: Record<string, string> = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.html': 'text/html; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
}
const stamp = dev
  ? 0
  : Math.floor(Math.max((await stat('dist/index.html')).mtimeMs, (await stat('server.ts')).mtimeMs))
const server = createServer(async (req, res) => {
  if (req.url === '/version') {
    res.setHeader('Cache-Control', 'no-store')
    res.end('Rooftop Rumble ' + stamp)
    return
  }
  if (vite) return vite.middlewares(req, res)
  try {
    const path = new URL(req.url || '/', 'http://localhost').pathname
    const file = resolve(dir, '.' + (path === '/' ? '/index.html' : path))
    if (!file.startsWith(dir + sep)) throw Error()
    const data = await readFile(file)
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
const sockets = new WebSocketServer({ server, path: '/game', maxPayload: 2048 })
type Client = { p: Player; key: string; ws: WebSocket | null; last: number; lost: number }
type Game = { s: State; clients: Client[]; keys: Map<number, Input> }
const games = new Map<string, Game>()
const waiting = new WeakSet<WebSocket>()
const send = (ws: WebSocket | null, data: object) => {
  if (ws?.readyState === 1) ws.send(JSON.stringify(data))
}
function broadcast(g: Game) {
  const data = encode(g.s)
  for (const { ws } of g.clients) if (ws?.readyState === 1 && ws.bufferedAmount < 50000) ws.send(data)
}
const reservation = 15000
function resetMatch(g: Game, notice?: string) {
  const { s } = g
  g.keys.clear()
  Object.assign(s, room(s.code, s.host, s.training), { players: s.players, notice })
  delete s.pause
  delete s.result
  for (const p of s.players) Object.assign(p, player(p.id, p.name, p.bot), { online: p.online })
}
function reconcile(g: Game, now = performance.now(), expired = false) {
  const { s } = g
  if (s.training || s.phase === 'lobby' || s.phase === 'end') return
  if (needsOpponent(s)) {
    const remaining = g.clients
      .filter((c) => !c.ws && eligible(s, c.p))
      .map((c) => c.lost + reservation - now)
    if (s.players.filter((p) => eligible(s, p)).length < 2 || !remaining.length) {
      resetMatch(
        g,
        expired
          ? 'Reservierung abgelaufen. Für die nächste Partie fehlt ein Gegner.'
          : 'Gegner hat den Raum verlassen. Die Partie wurde beendet.',
      )
      return
    }
    if (s.pause === undefined) {
      g.keys.clear()
      for (const p of s.players) {
        if (p.held >= 0 || p.holding >= 0) release(s, p)
        p.jumpBuffer = p.throwBuffer = 0
        p.lock = false
      }
    }
    s.pause = Math.max(0, Math.min(...remaining) / 1000)
    return
  }
  if (s.pause !== undefined) {
    delete s.pause
    if (s.phase === 'score') s.wait = 0
    else {
      s.wait = s.phase === 'play' ? 2 : 3
      s.phase = 'count'
    }
  }
  // With two live opponents left the round continues. A disconnected
  // participant can watch on return and rejoin at the next draw.
  if (s.phase !== 'score') for (const p of s.players) if (!p.online) p.alive = false
}
function disconnect(g: Game, c: Client) {
  if (c.p.holding >= 0 || c.p.held >= 0) release(g.s, c.p)
  c.ws = null
  c.p.online = c.p.ready = false
  c.lost = performance.now()
  g.keys.delete(c.p.id)
  if (g.s.host === c.p.id) g.s.host = g.clients.find((a) => a.ws)?.p.id ?? g.s.host
  reconcile(g, c.lost)
}
function remove(g: Game, c: Client, expired = false) {
  const { s } = g
  release(s, c.p)
  g.clients = g.clients.filter((a) => a !== c)
  s.players = s.players.filter((p) => p !== c.p)
  g.keys.delete(c.p.id)
  if (!g.clients.length) {
    games.delete(s.code)
    return
  }
  if (c.p.id === s.host) s.host = (g.clients.find((a) => a.ws) || g.clients[0]).p.id
  reconcile(g, performance.now(), expired)
  broadcast(g)
}
function wlanAddress() {
  const candidates = Object.entries(networkInterfaces()).flatMap(([name, addresses]) => {
    if (/virtual|vethernet|vpn|docker|wsl|vmnet|vbox|tailscale|wireguard|^(tun|tap)\d/i.test(name)) return []
    const wifi = /wi[ -]?fi|wlan|wireless|^wl[a-z0-9]+$/i.test(name)
    return (addresses ?? [])
      .filter((n) => n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.'))
      .map((n) => ({ address: n.address, wifi }))
  })
  return (candidates.find((n) => n.wifi) ?? candidates[0])?.address
}
sockets.on('connection', (ws, req) => {
  if (
    req.headers.origin &&
    (!URL.canParse(req.headers.origin) || new URL(req.headers.origin).host !== req.headers.host)
  ) {
    ws.close()
    return
  }
  ws.on('pong', () => waiting.delete(ws))
  let g: Game | undefined, c: Client | undefined
  const error = (msg: string) => send(ws, { error: msg })
  const welcome = () => {
    if (!g || !c) return
    send(ws, {
      id: c.p.id,
      key: c.key,
      code: g.s.code,
      lan: /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host ?? '')
        ? wlanAddress()
        : undefined,
    })
    broadcast(g)
  }
  send(ws, { hello: true })
  ws.on('error', () => ws.terminate())
  ws.on('message', (raw) => {
    let a
    try {
      a = JSON.parse(raw.toString())
    } catch {
      return
    }
    if (!a || typeof a.type !== 'string') return
    if (!g || !c) {
      if (a.type === 'seats') {
        const place = games.get(a.code)
        send(ws, { seats: place?.s.players.map((p) => p.id) ?? [], code: a.code })
        return
      }
      if (!['new', 'join', 'train', 'back'].includes(a.type)) return
      let game: Game | undefined
      if (a.type === 'new' || a.type === 'train') {
        let code = ''
        do {
          code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')
        } while (games.has(code))
        game = { s: room(code, 0, a.type === 'train'), clients: [], keys: new Map() }
        games.set(code, game)
      } else game = games.get(a.code)
      if (!game) return error('Raum nicht gefunden. Prüfe deinen Code.')
      const s = game.s
      if (a.type === 'back') {
        const old = game.clients.find((b) => b.key === a.key)
        if (!old) return error('Dein Platz ist nicht mehr reserviert.')
        // A refresh can reach the proxy before it forwards the previous socket's close.
        if (!old.ws && performance.now() - old.lost >= reservation) {
          remove(game, old, true)
          return error('Dein Platz ist nicht mehr reserviert.')
        }
        const previous = old.ws
        if (previous) {
          disconnect(game, old)
          old.key = randomBytes(24).toString('hex')
          game.keys.delete(old.p.id)
          previous.close(4001, 'Session resumed elsewhere')
        }
        old.ws = ws
        old.p.online = true
        reconcile(game)
        c = old
        g = game
        if (!game.clients.some((v) => v.p.id === s.host && v.ws)) s.host = old.p.id
        welcome()
        return
      }
      if (s.players.length >= 4 || (s.training && s.players.length)) return error('Dieser Raum ist voll.')
      const ids = [0, 1, 2, 3].filter((i) => !s.players.some((p) => p.id === i))
      const id = ids.includes(a.skin) ? a.skin : ids[0]
      const base =
        String(a.name || '')
          .replace(/[^\p{L}\p{N}_ .-]/gu, '')
          .trim()
          .slice(0, 14) || names[id]
      let name = base,
        i = 2
      while (s.players.some((p) => p.name === name)) name = base.slice(0, 12) + ' ' + i++
      const p = player(id, name)
      if (!s.players.length) s.host = id
      c = { ws, p, key: randomBytes(24).toString('hex'), last: 0, lost: 0 }
      g = game
      g.clients.push(c)
      s.players.push(p)
      if (!s.players.some((q) => q.online && q.id === s.host)) s.host = id
      reconcile(g)
      if (s.training) {
        if (mapIds.includes(a.map)) s.selected = a.map
        if (a.level === 'easy' || a.level === 'hard') s.level = a.level
        for (const other of ids)
          if (other !== id) s.players.push(player(other, names[other] + ' [Bot]', true))
        resetRound(s)
      }
      welcome()
      return
    }
    if (c.ws !== ws) return
    const s = g.s,
      p = c.p
    if (a.type === 'leave') {
      remove(g, c)
      g = undefined
      c = undefined
      send(ws, { left: true })
      return
    }
    if (a.type === 'retry' && s.training && (s.phase === 'play' || s.phase === 'score')) {
      const selected = s.selected
      if (a.same) {
        s.selected = s.mapId
        s.round--
      }
      resetRound(s)
      s.selected = selected
      g.keys.clear()
      broadcast(g)
      return
    }
    if (a.type === 'input') {
      if (s.phase !== 'play' || s.pause !== undefined || !p.alive) return
      const x = Number(a.x) || 0,
        z = Number(a.z) || 0,
        d = Math.max(1, Math.hypot(x, z))
      if (!Number.isFinite(d)) return
      const prev: Input = g.keys.get(p.id) ?? empty()
      g.keys.set(
        p.id,
        queueInput(prev, {
          x: x / d,
          z: z / d,
          grab: !!a.grab,
          dodge: !!a.dodge,
          jump: !!a.jump,
          push: !!a.push,
        }),
      )
      c.last = performance.now()
      return
    }
    if (a.type === 'ready' && s.phase === 'lobby') p.ready = !p.ready
    if (
      a.type === 'start' &&
      s.phase === 'lobby' &&
      s.host === p.id &&
      s.players.length >= 2 &&
      s.players.every((q) => q.ready && q.online)
    )
      resetRound(s)
    if (a.type === 'again' && s.phase === 'end' && s.host === p.id) {
      if (!s.training) {
        g.clients = g.clients.filter((client) => client.ws)
        s.players = s.players.filter((q) => q.online)
      }
      resetMatch(g)
      if (s.training) resetRound(s)
    }
    broadcast(g)
  })
  ws.on('close', () => {
    if (!c || !g || c.ws !== ws) return
    disconnect(g, c)
    broadcast(g)
  })
})
setInterval(() => {
  for (const ws of sockets.clients) {
    if (waiting.has(ws)) {
      ws.terminate()
      continue
    }
    if (ws.readyState === WebSocket.OPEN) {
      waiting.add(ws)
      ws.ping()
    }
  }
}, 5000)
let prev = performance.now(),
  bank = 0,
  frame = 0
setInterval(() => {
  const now = performance.now()
  bank += Math.min(0.25, (now - prev) / 1000)
  prev = now
  while (bank >= dt) {
    bank -= dt
    frame++
    for (const g of games.values()) {
      for (const c of g.clients) {
        if (!c.ws && now - c.lost >= reservation) remove(g, c, true)
        if (now - c.last > 300) g.keys.delete(c.p.id)
      }
      if (!g.clients.length || g.s.phase === 'lobby' || g.s.phase === 'end') continue
      const phase = g.s.phase
      if (g.s.pause !== undefined) reconcile(g, now)
      tick(g.s, g.keys)
      for (const input of g.keys.values()) {
        input.dodge = input.jump = input.push = input.grabbedAtPush = input.grabbedAtJump = false
        input.dodgeDirection = input.pushDirection = undefined
      }
      if (phase !== g.s.phase) g.keys.clear()
      if (frame % 3 === 0 || phase !== g.s.phase) broadcast(g)
    }
  }
}, 6)
server.listen(port, '0.0.0.0', () => {
  const ip = wlanAddress()
  console.log('Rooftop Rumble  http://localhost:' + port + (ip ? '  WLAN http://' + ip + ':' + port : ''))
})
