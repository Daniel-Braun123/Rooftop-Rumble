import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = 'artifacts/spieltest-2/'
const url = process.env.URL || 'http://127.0.0.1:5218'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
})
const viewport = { width: 1280, height: 720 }
const a = await browser.newPage({ viewport, recordVideo: { dir, size: viewport } })
const b = await browser.newPage({ viewport: { width: 980, height: 740 } })
const video = a.video()
const pages = [a, b]
const all = (fn) => Promise.all(pages.map(fn))
const wait = (fn) => a.waitForFunction(fn, null, { timeout: 4500 })
const snap = async (label) => {
  const s = await a.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.state)
  console.log(
    label,
    s.time,
    s.players.map((p) => [p.x, p.z, p.y, p.action, p.grip, p.hang]),
  )
}
const walk = async (p, k, ms) => {
  await p.keyboard.down(k)
  await p.waitForTimeout(ms)
  await p.keyboard.up(k)
}
try {
  await all((p) => p.goto(url))
  await a.click('#create')
  await a.click('[data-skin="1"]')
  await a.click('#setup .hot')
  await b.click('#join')
  await b.fill('#code', await a.innerText('.roomcode'))
  await b.click('#setup .hot')
  await all((p) => p.click('#ready'))
  await a.getByText('Partie starten').click()
  await all((p) => p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state.phase === 'play'))
  await a.evaluate(() => {
    const log = (window.log = [])
    const frame = () => {
      const { state: s, framing } = window.__THREE_GAME_DIAGNOSTICS__
      log.push({
        time: s.time,
        ...framing,
        players: s.players.map(({ x, y, z, action, grip, holding, hang, grabs }) => ({
          x,
          y,
          z,
          action,
          grip,
          holding,
          hang,
          grabs,
        })),
      })
      requestAnimationFrame(frame)
    }
    frame()
  })
  await all((p, i) => walk(p, i ? 'd' : 'a', 345))
  await all((p, i) => walk(p, i ? 'w' : 's', 731))
  await all((p, i) => walk(p, i ? 'a' : 'd', 970))
  await a.waitForTimeout(140)
  await snap('Rampen')
  await all((p) => walk(p, 's', 430))
  await a.waitForTimeout(200)
  await snap('Deck')
  await a.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state.time >= 7.3)
  await a.keyboard.down('e')
  await b.keyboard.down('a')
  await b.waitForTimeout(153)
  await a.keyboard.down('d')
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].holding >= 0)
  await Promise.all([a.keyboard.up('d'), b.keyboard.up('a')])
  await b.keyboard.down('e')
  await snap('Griff')
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].grip >= 1.07)
  await a.keyboard.press('f')
  await a.keyboard.up('e')
  await a.keyboard.down('d')
  await a.waitForTimeout(190)
  await snap('Wurf')
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].hang > 0)
  await snap('Kante')
  if (await a.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].y < 0)) {
    await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].y === 0)
  }
  await a.keyboard.down('e')
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].holding >= 0)
  await a.keyboard.up('d')
  await a.keyboard.down('a')
  await snap('Hilfe')
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].grabs > 0)
  await a.keyboard.up('a')
  await a.keyboard.up('e')
  await b.keyboard.up('e')
  await snap('Oben')
  await a.waitForTimeout(1750)
  const log = await a.evaluate(() => window.log)
  assert.ok(log.every((e) => e.within.length === 2 && e.within.every(Boolean)))
  assert.ok(log.some((e) => e.focus > 0.8))
  writeFileSync(dir + 'duell.json', JSON.stringify(log))
  await a.close()
  await video.saveAs(dir + 'Parkdeck.webm')
  await video.delete()
} finally {
  await snap('Ende').catch(() => {})
  await browser.close()
}
