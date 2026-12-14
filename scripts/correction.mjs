import { browser, probe, url, save } from './probe.mjs'
import WebSocket from 'ws'
import assert from 'node:assert/strict'
try {
  const page = await probe()
  let dropped = 0
  await page.routeWebSocket('**/game', (s) => {
    const server = s.connectToServer()
    s.onMessage((d) => {
      const packet = JSON.parse(String(d))
      if (packet.type === 'input' && packet.push && !dropped) {
        dropped++
        return
      }
      server.send(d)
    })
  })
  await page.goto(url)
  await page.click('#create')
  await page.click('#setup .hot')
  const code = await page.innerText('.roomcode')
  const guest = new WebSocket(url.replace('http', 'ws') + '/game')
  guest.on('open', () => guest.send(JSON.stringify({ type: 'join', code, skin: 1 })))
  guest.on('message', (d) => {
    if (JSON.parse(d).key) guest.send('{"type":"ready"}')
  })
  await page.click('#ready')
  await page.getByText('Partie starten').click()
  const playing = () => page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state?.phase === 'play')
  await playing()
  const state = () =>
    page.evaluate(() => {
      const p = window.__THREE_GAME_DIAGNOSTICS__.state.players[0]
      return {
        action: p.action,
        score: p.score,
        x: p.x,
        turn: actors[0].limbs[0].arm.rotation.x,
        ring: actors[0].ring.scale.x,
      }
    })
  const before = await state()
  await page.keyboard.press('f')
  await page.waitForFunction(() => actors[0].ring.scale.x > 1.03)
  const preview = await state()
  await page.waitForTimeout(430)
  const corrected = await state()
  assert.equal(dropped, 1)
  assert.ok(Math.abs(preview.turn - before.turn) > 0.12)
  assert.ok(Math.abs(corrected.turn - before.turn) < 0.04)
  assert.equal(corrected.ring, 1)
  assert.equal(corrected.action, before.action)
  assert.equal(corrected.score, 0)
  await page.keyboard.press('f')
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].action === 'miss')
  await page.reload()
  await playing()
  await page.waitForTimeout(300)
  const restored = await state()
  assert.equal(restored.ring, 1)
  assert.equal(restored.score, 0)
  assert.equal(restored.x, before.x)
  console.log({ before, preview, corrected, restored })
  save('korrektur', { before, preview, corrected, restored })
  guest.close()
} finally {
  await browser.close()
}
