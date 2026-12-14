import { chromium } from 'playwright'
import { mapIds } from '../src/game/maps.ts'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = 'artifacts/3d-abnahme/'
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const results = [],
  errors = []
p.on('pageerror', (err) => errors.push(err.message))
p.on('response', (r) => {
  if (r.status() >= 400) errors.push([r.status(), r.url()])
})
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
try {
  await p.goto(process.env.URL || 'http://localhost:5190')
  await p.waitForSelector('#home')
  await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__)
  await p.screenshot({ path: dir + 'produktion.png' })
  for (const map of mapIds) {
    await p.selectOption('#map', map)
    await p.click('#practice')
    await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state?.phase === 'play')
    const t = await p.evaluate(() => performance.now())
    await p.keyboard.down('d')
    await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].vx > 0)
    const inputMs = await p.evaluate((t) => performance.now() - t, t)
    await p.waitForTimeout(295)
    await p.keyboard.up('d')
    await p.keyboard.press('Space')
    await p.waitForTimeout(260)
    await p.keyboard.press('f')
    await p.waitForTimeout(750)
    await p.keyboard.down('s')
    await p.keyboard.down('e')
    await p.waitForTimeout(640)
    await p.keyboard.up('s')
    await p.keyboard.up('e')
    await p.keyboard.press('Shift')
    await p.waitForTimeout(430)
    await p.keyboard.press('f')
    await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state.phase === 'score', null, {
      timeout: 65000,
    })
    const s = await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.state)
    results.push({
      map: s.mapId,
      round: s.round,
      seconds: s.time,
      score: s.players.map((q) => q.score),
      winner: s.winner,
      highlight: s.highlight,
      inputMs,
      errors,
    })
    console.log(results.at(-1))
    assert.equal(s.mapId, map)
    assert.equal(
      s.players.reduce((n, q) => n + q.score, 0),
      s.winner < 0 ? 0 : 1,
    )
    await p.screenshot({ path: dir + map + '-ergebnis.png' })
    await p.click('#exit')
    await p.click('#leave')
    writeFileSync(dir + 'spielverlauf.json', JSON.stringify(results, null, 2))
  }
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
