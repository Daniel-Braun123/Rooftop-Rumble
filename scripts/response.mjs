import { browser, probe, out, url, save, errors } from './probe.mjs'
import { decode } from '../src/game/wire.ts'
import WebSocket from 'ws'
import assert from 'node:assert/strict'
try {
  for (const delay of [0, 50]) {
    const p = await probe()
    if (delay)
      await p.routeWebSocket('**/game', (s) => {
        const server = s.connectToServer()
        s.onMessage((d) => setTimeout(() => server.send(d), delay))
        server.onMessage((d) => setTimeout(() => s.send(d), delay))
      })
    await p.goto(url)
    await p.click('#create')
    await p.click('#setup .hot')
    const code = await p.innerText('.roomcode')
    const guest = new WebSocket(url.replace('http', 'ws') + '/game')
    guest.on('open', () => guest.send(JSON.stringify({ type: 'join', code, skin: 1 })))
    let approach = false
    guest.on('message', (d) => {
      const packet = JSON.parse(d)
      if (packet.key) guest.send('{"type":"ready"}')
      if (approach && packet.state) {
        const [a, b] = decode(packet.state).players
        guest.send(JSON.stringify({ type: 'input', x: (a.x + 1.32 - b.x) * 1.5, z: (a.z - b.z) * 1.5 }))
      }
    })
    await p.click('#ready')
    await p.getByText('Partie starten').click()
    await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state.phase === 'play')
    await p.evaluate(() => {
      const a = actors[0]
      const read = () => ({
        yaw: a.root.rotation.y,
        y: a.root.position.y + a.hips.position.y * 1.24,
        arm: a.limbs[0].arm.rotation.x,
        lean: a.hips.rotation.z,
        x: a.root.position.x,
      })
      const result = (window.result = [])
      let e
      window.addEventListener(
        'keydown',
        (k) => {
          const dir = k.code === 'KeyA' ? -1 : k.code === 'KeyD' ? 1 : 0
          e = {
            input: performance.now(),
            dir,
            kind: dir ? 'turn' : k.code === 'KeyF' ? 'push' : 'jump',
            before: read(),
          }
          result.push(e)
        },
        true,
      )
      window.onState = (s) => {
        if (!e || e.confirm) return
        const q = s.players[0]
        if (e.dir ? q.dx * e.dir > 0.99 : q.flash > 0 && q.action === (e.kind === 'jump' ? 'jump' : 'push'))
          e.confirm = performance.now()
      }
      const original = view.renderer.render.bind(view.renderer)
      view.renderer.render = (...args) => {
        original(...args)
        if (!e) return
        const now = performance.now(),
          v = read(),
          b = e.before
        const arrow = a.arrow.matrixWorld.elements[12] - a.ring.position.x
        if (!e.ring && a.ring.visible && a.ring.scale.x > 1.025 && (!e.dir || arrow * e.dir > 0.4))
          e.ring = now
        const angle = Math.atan2(Math.sin(v.yaw - b.yaw), Math.cos(v.yaw - b.yaw))
        if (
          !e.body &&
          (e.dir
            ? (Math.abs(angle) > 0.12 && Math.sin(v.yaw) * e.dir > Math.sin(b.yaw) * e.dir) ||
              (v.lean - b.lean) * e.dir < -0.07
            : e.kind === 'jump'
              ? Math.abs(v.y - b.y) > 0.045
              : Math.abs(v.arm - b.arm) > 0.16)
        ) {
          e.body = now
          e.after = v
        }
        if (
          !e.motion &&
          (e.dir
            ? (v.x - b.x) * e.dir > 0.025
            : e.kind === 'jump'
              ? a.root.position.y > 0.05
              : v.arm - b.arm < -0.16)
        )
          e.motion = now
      }
    })
    for (let i = 0; i < 20; i++) {
      const k = i % 2 ? 'd' : 'a'
      await p.keyboard.down(k)
      await p.waitForTimeout(210)
      await p.keyboard.up(k)
      await p.waitForTimeout(280)
    }
    approach = true
    await p.waitForTimeout(2450)
    for (const [k, t] of [
      ['f', 1640],
      ['Space', 950],
    ])
      for (let i = 0; i < 10; i++) {
        await p.keyboard.press(k)
        await p.waitForTimeout(t)
      }
    const result = await p.evaluate(() => window.result)
    save('treffer-' + delay * 2, result)
    for (const kind of ['turn', 'jump', 'push']) {
      const events = result.filter((e) => e.kind === kind)
      for (const key of ['ring', 'body', 'confirm', 'motion']) {
        const a = events
          .filter((e) => e[key])
          .map((e) => e[key] - e.input)
          .sort((a, b) => a - b)
        assert.equal(a.length, events.length, kind + ' ' + key + ' ' + a.length)
        console.log(
          delay * 2,
          kind,
          key,
          a.length,
          (a[a.length / 2 - 1] + a[a.length / 2]) / 2,
          a[Math.ceil(a.length * 0.95) - 1],
        )
      }
    }
    guest.close()
    await p.close()
  }
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
