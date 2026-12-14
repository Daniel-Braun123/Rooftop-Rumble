import { chromium } from 'playwright'
import { PNG } from 'pngjs'
import assert from 'node:assert/strict'
import { mapIds } from '../src/game/maps.ts'
import { collapseTimes } from '../src/game/rounds.ts'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const path = 'artifacts/3d-abnahme/'
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' && errors.length < 12) errors.push(m.text())
  })
  const shot = async (n) => {
    await page.waitForTimeout(360)
    const png = PNG.sync.read(await page.locator('canvas').screenshot())
    assert.ok(new Set(png.data).size > 90)
    await page.screenshot({ path: path + n + '.png' })
    console.log(n)
  }
  await page.goto(process.env.URL || 'http://localhost:5204')
  await page.waitForFunction(() => window.__ROOF_DEV__)
  await shot('start')
  await page.click('#create')
  await shot('auswahl')
  await page.fill('#name', 'Test')
  for (let i = 0; i < 5; i++) await page.click('[data-spin="1"]')
  await shot('rueckseite')
  await page.keyboard.press('Escape')
  for (const id of mapIds) {
    await page.selectOption('#map', id)
    await page.click('#practice')
    await page.waitForFunction(
      (id) =>
        window.__THREE_GAME_DIAGNOSTICS__.state?.mapId === id &&
        window.__THREE_GAME_DIAGNOSTICS__.state.phase === 'play',
      id,
    )
    await page.keyboard.down('d')
    await page.waitForTimeout(145)
    await page.keyboard.up('d')
    await shot(id + '-spiel')
    if (id === 'radar') {
      await page.evaluate(() => window.__ROOF_DEV__.freeze(0, 5.3))
      await shot('radar-deckung')
    }
    const t = collapseTimes(id)[0]
    for (const [name, offset, time] of [
      ['warnung', 0, t - 1],
      ['links', -7, t + 1.5],
      ['rechts', 7, t + 1.5],
    ]) {
      await page.evaluate(([x, t]) => window.__ROOF_DEV__.freeze(x, t), [offset, time])
      await shot(id + '-' + name)
    }
    await page.evaluate(() => window.__ROOF_DEV__.resume())
    if (id === 'baustellendach') {
      for (let round = 2; round <= 4; round++) {
        await page.keyboard.down('w')
        await page.waitForSelector('#retry', { timeout: 8000 })
        await page.keyboard.up('w')
        await page.click('#retry')
        await page.waitForFunction(
          (r) =>
            window.__THREE_GAME_DIAGNOSTICS__.state.round === r &&
            window.__THREE_GAME_DIAGNOSTICS__.state.phase === 'play',
          round,
        )
        await page.keyboard.down('d')
        await shot('kran17-variante-' + round)
        await page.keyboard.up('d')
      }
    }
    await page.click('#exit')
    await page.click('#leave')
  }
  console.log(errors)
  assert.equal(errors.length, 0)
} finally {
  await b.close()
}
