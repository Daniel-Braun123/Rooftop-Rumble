import { test, expect, type Page } from '@playwright/test'
import { mapIds } from '../src/game/maps'
import { collapseTimes } from '../src/game/rounds'
import { PNG } from 'pngjs'
const folder = 'artifacts/spieltest-3/'
const state = (p: Page) => p.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state)
const playing = (p: Page) =>
  p.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state?.phase === 'play')
async function join(page: Page, code: string, n: number) {
  await page.click('#join')
  await page.fill('#code', code)
  await page.click('[data-skin="' + n + '"]')
  await page.click('#setup .hot')
}
async function pair(a: Page, b: Page) {
  await a.click('#create')
  await a.click('#setup .hot')
  const code = await a.innerText('.roomcode')
  await join(b, code, 1)
  await Promise.all([a.click('#ready'), b.click('#ready')])
  await expect(a.locator('#ready')).toHaveText('Partie starten')
  await a.click('#ready')
  await playing(a)
  return code
}
async function meet(a: Page, b: Page) {
  await a.keyboard.down('e')
  await Promise.all([a.keyboard.down('d'), a.keyboard.down('s'), b.keyboard.down('a'), b.keyboard.down('w')])
  await a.waitForFunction(
    () => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].holding === 1,
    null,
    { timeout: 3500 },
  )
  await Promise.all([a.keyboard.up('d'), a.keyboard.up('s'), b.keyboard.up('a'), b.keyboard.up('w')])
}
test('Zehn Wechsel, alle Karten, Grafik und erneuter Beitritt', async ({ page }) => {
  await page.setViewportSize({ width: 980, height: 740 })
  await page.goto('/')
  await page.click('#settings')
  await page.selectOption('#quality', 'low')
  await page.locator('#volume').fill('24')
  await page.keyboard.press('Escape')
  await page.reload()
  await page.click('#settings')
  await expect(page.locator('#quality')).toHaveValue('low')
  await expect(page.locator('#volume')).toHaveValue('24')
  await page.keyboard.press('Escape')
  await expect(page.locator('#map option')).toHaveText([
    'Zufall',
    'Baustellendach',
    'Frachtkai',
    'Radarstation',
  ])
  const memory = []
  for (let i = 0; i < 11; i++) {
    const id = mapIds[i % mapIds.length]
    await page.selectOption('#map', id)
    await page.selectOption('#level', ['easy', 'normal', 'hard'][i % 3])
    await page.click('#practice')
    await playing(page)
    const s = await state(page)
    expect(s.mapId).toBe(id)
    expect(s.players).toHaveLength(4)
    expect(s.level).toBe(['easy', 'normal', 'hard'][i % 3])
    expect(await page.locator('canvas').count()).toBe(1)
    expect(await page.locator('#world .tag').count()).toBe(4)
    const png = PNG.sync.read(await page.locator('canvas').screenshot())
    expect(new Set(png.data).size).toBeGreaterThan(90)
    memory.push(await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.memory))
    if (i < mapIds.length) await page.screenshot({ path: folder + id + '-schmal.png' })
    await page.click('#repeat')
    await expect.poll(async () => (await state(page)).phase).toBe('count')
    expect((await state(page)).mapId).toBe(id)
    await page.click('#exit')
    await page.click('#leave')
    await expect(page.locator('#home')).toBeVisible()
  }
  expect(memory[10]).toEqual(memory[10 - mapIds.length])
  console.log('GPU-Ressourcen', JSON.stringify(memory))
})
test('Verzögerte Sitzung, später Beitritt, Griffabbruch und Leitungswechsel', async ({
  page: a,
  browser,
  baseURL,
}) => {
  const b = await browser.newPage(),
    c = await browser.newPage()
  try {
    // Delay only the guest's WebSocket by 50 ms each way, preserving FIFO ordering.
    await b.routeWebSocket('**/game', (socket) => {
      const server = socket.connectToServer()
      socket.onMessage((data) => setTimeout(() => server.send(data), 50))
      server.onMessage((data) => setTimeout(() => socket.send(data), 50))
    })
    await Promise.all([a, b, c].map((p) => p.goto(baseURL!)))
    const code = await pair(a, b)
    await join(c, code, 2)
    await expect(c.locator('#actions')).toContainText('schaust zu')
    await meet(a, b)
    await expect.poll(async () => (await state(b)).players[0].holding).toBe(1)
    const common = async (page: Page) => {
      const s = await state(page)
      return [
        s.mapId,
        s.round,
        collapseTimes(s.mapId).filter((t) => s.time >= t),
        s.players.map((p: any) => [p.id, p.score, p.held, p.holding]),
      ]
    }
    expect(await common(b)).toEqual(await common(a))
    await a.reload()
    await playing(a)
    await expect.poll(async () => (await state(a)).players[0].holding).toBe(-1)
    expect((await state(a)).players).toHaveLength(3)
    expect((await state(a)).host).toBe(1)
    await a.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.time > 12.5)
    expect(await common(b)).toEqual(await common(a))
    await a.keyboard.down('a')
    await b.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.phase === 'score')
    await a.keyboard.up('a')
    await a.reload()
    await a.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state?.phase === 'score')
    expect((await state(a)).players[1].score).toBe(1)
    expect(await common(a)).toEqual(await common(b))
    await playing(c)
    expect((await state(c)).players[2].alive).toBe(true)
  } finally {
    await b.close()
    await c.close()
  }
})
test('Echte Tasten für Schubser, verpasste und gelungene Befreiung', async ({
  page: a,
  browser,
  baseURL,
}) => {
  const b = await browser.newPage()
  try {
    await Promise.all([a.goto('/'), b.goto(baseURL!)])
    await pair(a, b)
    await a.keyboard.press('f')
    await expect.poll(async () => (await state(a)).players[0].action).toBe('miss')
    await meet(a, b)
    await b.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[1].grip >= 0.275)
    await b.keyboard.press('Space')
    await expect.poll(async () => (await state(b)).players[1].action).toBe('free')
    await a.keyboard.up('e')
    await a.waitForTimeout(950)
    await a.keyboard.down('e')
    await a.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].grip > 0.66)
    await b.keyboard.press('Space')
    await a.waitForTimeout(130)
    expect((await state(a)).players[0].holding).toBe(1)
    await a.keyboard.up('e')
    await a.waitForTimeout(310)
    await a.keyboard.press('f')
    await expect.poll(async () => (await state(b)).players[1].impact).toBe('push')
  } finally {
    await b.close()
  }
})

test('Fehlversuche und gemeinsame Abklingzeit über echte Tasten', async ({ page: a, browser, baseURL }) => {
  const b = await browser.newPage()
  try {
    await Promise.all([a.goto('/'), b.goto(baseURL!)])
    await pair(a, b)
    await a.keyboard.down('e')
    await a.waitForTimeout(125)
    expect((await state(a)).players[0].holding).toBe(-1)
    await a.keyboard.up('e')
    await a.keyboard.press('Shift')
    await a.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].parry > 0)
    await a.waitForTimeout(360)
    await a.keyboard.down('d')
    await a.keyboard.press('Shift')
    await a.waitForTimeout(90)
    await a.keyboard.up('d')
    expect((await state(a)).players[0].dash).toBe(0)
    await a.keyboard.press('Space')
    await a.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].y > 0.5)
    await a.keyboard.press('Space')
    await a.keyboard.press('f')
    await a.waitForFunction(
      () => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].action === 'slam',
    )
    await a.waitForTimeout(620)
    await a.keyboard.press('Space')
    await a.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].y > 0.5)
    await a.keyboard.press('f')
    await a.waitForTimeout(140)
    const p = (await state(a)).players[0]
    expect(p.slam).toBe(false)
    expect(p.slamCD).toBeGreaterThan(0)
    await a.waitForTimeout(720)
    await meet(a, b)
    await a.keyboard.press('f')
    await a.waitForTimeout(680)
    expect((await state(a)).players[0].holding).toBe(1)
    await a.keyboard.up('e')
  } finally {
    await b.close()
  }
})

import { writeFileSync } from 'node:fs'
import { decode } from '../src/game/wire'
test('Nutzbares Befreiungsfenster mit 50 ms pro Richtung', async ({ page: a, browser, baseURL }) => {
  const b = await browser.newPage()
  const trials = []
  let start = 0,
    step = 0
  try {
    await b.routeWebSocket('**/game', (ws) => {
      const server = ws.connectToServer()
      ws.onMessage((data) => setTimeout(() => server.send(data), 50))
      server.onMessage((data) => {
        const packet = JSON.parse(data.toString())
        if (packet.state) {
          const guest = decode(packet.state).players[1]
          if (!start && guest?.held === 0 && guest.gripStep >= 15 && guest.gripStep <= 33) {
            start = Date.now()
            step = guest.gripStep
          }
        }
        setTimeout(() => ws.send(data), 50)
      })
    })
    await Promise.all([a.goto('/'), b.goto(baseURL!)])
    await pair(a, b)
    await b.evaluate(() => {
      const w = window as any
      const hud = document.getElementById('actions')!
      new MutationObserver(() => {
        if (hud.textContent?.includes('Jetzt befreien!')) w.promptStart = Date.now()
        else if (w.promptStart && !w.promptEnd) w.promptEnd = Date.now()
      }).observe(hud, { childList: true })
      addEventListener('keydown', (e) => {
        if (e.code === 'Space') w.pressTime = Date.now()
      })
    })
    for (const ms of [-1, 65, 125, 155, 180, 240]) {
      start = step = 0
      await b.evaluate(() => {
        const w = window as any
        w.promptStart = w.promptEnd = w.pressTime = 0
      })
      if (ms === -1) await meet(a, b)
      else await a.keyboard.down('e')
      await b.waitForFunction(
        (ms) => !!(window as any).promptStart && Date.now() - (window as any).promptStart >= ms,
        ms,
        { timeout: 3500 },
      )
      if (ms >= 0) await b.keyboard.press('Space')
      await b.waitForFunction(() => !!(window as any).promptEnd)
      await b.waitForTimeout(140)
      const timing = await b.evaluate(() => {
        const {
          promptStart,
          promptEnd,
          pressTime,
          __THREE_GAME_DIAGNOSTICS__: { state },
        } = window as any
        return {
          promptStart,
          visible: promptEnd - promptStart,
          pressed: pressTime ? pressTime - promptStart : null,
          held: state.players[1].held,
          tried: state.players[1].tried,
          success: state.players[1].held === -1 && state.players[1].action === 'free',
        }
      })
      trials.push({
        firstStep: step,
        estimatedUsableMs: Math.round(start + ((33 - step) * 1000) / 60 - 50 - timing.promptStart),
        ...timing,
      })
      await a.keyboard.up('e')
      await a.waitForTimeout(940)
    }
    writeFileSync(folder + 'latenz.json', JSON.stringify(trials, null, 2))
    expect(trials[1].success).toBe(true)
    expect(trials.at(-1)?.success).toBe(false)
    expect(trials.at(-1)?.tried).toBe(true)
  } finally {
    await b.close()
  }
})
