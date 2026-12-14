import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
const root = 'artifacts/3d-abnahme/'
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const viewport = { width: 1280, height: 720 }
const a = await browser.newPage({
  viewport,
  recordVideo: { dir: 'test-results/rr-recordings', size: viewport },
})
const b = await browser.newPage({ viewport: { width: 840, height: 640 } })
const url = process.env.URL || 'http://localhost:5204'
const log = []
const record = async (event) => {
  const s = await a.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.state)
  const row = {
    event,
    time: s.time,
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
  }
  log.push(row)
  console.log(JSON.stringify(row))
}
const wait = async (fn) => a.waitForFunction(fn, null, { timeout: 3500 })
try {
  await Promise.all([a.goto(url), b.goto(url)])
  await a.click('#create')
  await a.click('[data-skin="1"]')
  await a.click('#setup .hot')
  await b.click('#join')
  await b.fill('#code', await a.innerText('.roomcode'))
  await b.click('#setup .hot')
  await Promise.all([a.click('#ready'), b.click('#ready')])
  await a.waitForFunction(() => document.querySelector('#ready').textContent.includes('starten'))
  await a.click('#ready')
  await a.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state.phase === 'play')
  await b.keyboard.down('w')
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].z <= -3.63)
  await b.keyboard.up('w')
  await a.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state.time >= 8.85)
  await a.keyboard.down('e')
  await Promise.all([a.keyboard.down('d'), b.keyboard.down('a')])
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].holding >= 0)
  await b.keyboard.up('a')
  await record('Griff')
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].x >= 2.64)
  await a.keyboard.up('d')
  await b.keyboard.down('e')
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].grip >= 1.09)
  await a.keyboard.press('f')
  await a.keyboard.up('e')
  await a.keyboard.down('d')
  await a.waitForTimeout(180)
  await record('Wurf')
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].hang > 0)
  await record('Kantenfang')
  await a.keyboard.down('e')
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].holding >= 0)
  await a.keyboard.up('d')
  await a.keyboard.down('a')
  await record('Rettungsgriff')
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].climb > 0)
  await a.keyboard.up('e')
  await b.keyboard.up('e')
  await a.waitForTimeout(245)
  await a.keyboard.up('a')
  await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].grabs === 1)
  await record('Oben')
  await a.waitForTimeout(1750)
  writeFileSync(root + 'rettung-einsturz.json', JSON.stringify(log, null, 2))
  await a.close()
  await a.video().saveAs(root + 'griff-wurf-rettung-einsturz.webm')
} catch (err) {
  await record('Abbruch')
  throw err
} finally {
  await browser.close()
}
