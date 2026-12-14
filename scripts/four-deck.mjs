import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = 'artifacts/spieltest-2/'
const url = process.env.URL || 'http://127.0.0.1:5218'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
})
try {
  const pages = await Promise.all(
    [0, 1, 2, 3].map(() => browser.newPage({ viewport: { width: 980, height: 740 } })),
  )
  const all = (fn) => Promise.all(pages.map(fn))
  const a = pages[0]
  await all((p) => p.goto(url))
  await a.click('#create')
  await a.fill('#name', 'Kameraperson01')
  await a.click('#setup .hot')
  const code = await a.innerText('.roomcode')
  await all(async (p, i) => {
    if (i) {
      await p.click('#join')
      await p.fill('#code', code)
      await p.fill('#name', 'Stuntcrew0000' + i)
      await p.click('[data-skin="' + i + '"]')
      await p.click('#setup .hot')
    }
    await p.click('#ready')
  })
  await a.getByText('Partie starten').click()
  await all((p) => p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state.phase === 'play'))
  await all((p) => p.keyboard.press('Space'))
  const rows = []
  for (const t of [1, 8.7, 10.7, 12.2]) {
    await all((p) => p.waitForFunction((t) => window.__THREE_GAME_DIAGNOSTICS__.state.time >= t, t))
    const row = await all((p) =>
      p.evaluate(() => {
        const { state: s, framing } = window.__THREE_GAME_DIAGNOSTICS__
        return {
          map: s.mapId,
          time: s.time,
          warning: document.querySelector('#warning').textContent,
          ...framing,
        }
      }),
    )
    console.log(row)
    rows.push(row)
    for (const r of row) {
      assert.equal(r.map, 'parkdeck')
      assert.equal(r.focus, 0)
      assert.deepEqual(r.within, [true, true, true, true])
      assert.equal(!!r.warning, t === 8.7)
    }
    await a.screenshot({ path: dir + 'vier-' + t + '.png' })
  }
  writeFileSync(dir + 'vier.json', JSON.stringify(rows, null, 2))
} finally {
  await browser.close()
}
