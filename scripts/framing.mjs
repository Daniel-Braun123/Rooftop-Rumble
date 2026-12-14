import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
const root = 'artifacts/3d-abnahme/'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(process.env.URL || 'http://localhost:5204')
  for (const map of ['baustellendach', 'parkdeck']) {
    await page.selectOption('#map', 'baustellendach')
    await page.click('#practice')
    await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state?.phase === 'play')
    await page.evaluate((map) => {
      const f = window.__ROOF_DEV__.freeze(0, 2)
      f.mapId = map
      if (map === 'baustellendach') {
        f.players.forEach((p) => {
          p.x = Math.sign(p.x) * 9.4
          p.z = Math.sign(p.z) * 9.4
        })
        Object.assign(f.players[0], {
          x: -10.29,
          y: -1.32,
          edgeX: -9.98,
          edgeY: 0,
          edgeZ: -9.4,
          hang: 1.55,
          dx: 1,
          dz: 0,
        })
      } else {
        Object.assign(f.players[0], { x: 0, z: -4, y: 0 })
        Object.assign(f.players[1], { x: 0, z: -4, y: 3.6 })
      }
      // Force a camera refit after placing the test fixture.
      f.code += '-framing'
    }, map)
    for (const [width, height] of [
      [1920, 1080],
      [1280, 720],
      [960, 740],
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(380)
      const tags = await page
        .locator('#world .tag:visible')
        .evaluateAll((nodes) => nodes.map((el) => el.getBoundingClientRect().toJSON()))
      console.log(
        map,
        width,
        tags.map((t) => [Math.round(t.x), Math.round(t.y)]),
      )
      assert.equal(tags.length, 4)
      for (const t of tags) assert.ok(t.x >= 0 && t.right < width && t.y >= 0 && t.bottom < height)
      await page.screenshot({ path: root + map + '-kamera-' + width + '.png' })
    }
    await page.evaluate(() => window.__ROOF_DEV__.resume())
    await page.click('#exit')
    await page.click('#leave')
  }
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.selectOption('#map', 'baustellendach')
  await page.click('#practice')
  await page.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state?.phase === 'play')
  await page.evaluate(() => {
    window.framesAfterKey = []
    window.addEventListener('keydown', () => {
      const before = performance.now(),
        frame = window.__THREE_GAME_DIAGNOSTICS__.render.frame
      requestAnimationFrame(() =>
        window.framesAfterKey.push({
          ms: performance.now() - before,
          drawn: window.__THREE_GAME_DIAGNOSTICS__.render.frame > frame,
        }),
      )
    })
  })
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press(i % 2 ? 'a' : 'd')
    await page.waitForTimeout(75)
  }
  const frames = await page.evaluate(() => window.framesAfterKey)
  writeFileSync(root + 'reaktion.json', JSON.stringify({ frames, errors }, null, 2))
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
