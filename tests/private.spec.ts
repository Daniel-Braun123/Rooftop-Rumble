import { test, expect, type Browser, type Page } from '@playwright/test'
const dir = 'artifacts/spieltest-3/'
const state = (p: Page) => p.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state)
const phase = (p: Page, phase: string) =>
  p.waitForFunction((v) => (window as any).__THREE_GAME_DIAGNOSTICS__.state?.phase === v, phase)
async function enter(browser: Browser, base: string, name: string, skin: number, code?: string) {
  const p = await browser.newPage({ viewport: { width: 1080, height: 720 } })
  await p.goto(base)
  await expect(p.locator('#connection')).toContainText('online')
  await p.click(code ? '#join' : '#create')
  if (code) await p.fill('#code', code)
  await p.fill('#name', name)
  await p.click('[data-skin="' + skin + '"]')
  await p.click('#setup .hot')
  return p
}
async function start(browser: Browser, base: string, n = 2) {
  const a = await enter(browser, base, 'Ada', 0)
  const code = await a.innerText('.roomcode')
  const others: Page[] = []
  for (const name of ['Ben', 'Cleo'].slice(0, n - 1)) {
    const guest = await enter(browser, base, name, others.length + 1, code)
    await expect(guest.locator('.roomcode')).toHaveText(code)
    others.push(guest)
  }
  const pages = [a, ...others]
  await Promise.all(pages.map((p) => p.click('#ready')))
  await expect(a.locator('#ready')).toHaveText('Partie starten')
  await a.click('#ready')
  return { a, others, pages, code }
}
async function fall(p: Page, finish = 'score') {
  await phase(p, 'play')
  const key = await p.evaluate(() => {
    const { state, id } = (window as any).__THREE_GAME_DIAGNOSTICS__
    return state.players.find((v: any) => v.id === id).x > 0 ? 'd' : 'a'
  })
  await p.keyboard.down(key)
  await phase(p, finish)
  await p.keyboard.up(key)
}
test('Reservierung nach Sieg verhindert zwei Geisterpunkte und endet in der Lobby', async ({
  browser,
  baseURL,
}) => {
  const {
    a,
    others: [b],
  } = await start(browser, baseURL!)
  await fall(b)
  const token = await b.evaluate(() => sessionStorage.session)
  await b.close()
  await a.waitForTimeout(13700)
  const s = await state(a)
  console.log('13,7 Sekunden', s.phase, s.round, s.players[0].score, s.time)
  expect(s.players[0].score).toBe(1)
  expect(s.round).toBe(1)
  await expect(a.locator('#message')).toContainText('Warte auf Rückkehr')
  await expect(a.locator('#lobby')).toContainText('abgelaufen')
  const late = await browser.newPage()
  await late.addInitScript((v) => (sessionStorage.session = v), token)
  await late.goto(baseURL!)
  await expect(late.locator('#toast')).toContainText('nicht mehr reserviert')
  await late.close()
  await a.close()
})
test('Sieger verlässt Podium und ein Gast übernimmt sein Outfit', async ({ browser, baseURL }) => {
  const { a, others, code } = await start(browser, baseURL!, 3)
  const [b, c] = others
  for (const finish of ['score', 'score', 'end']) await Promise.all(others.map((p) => fall(p, finish)))
  async function compare(step: string) {
    await Promise.all(
      others.map(async (p, i) => {
        await p.screenshot({ path: dir + 'podest-' + step + '-' + i + '.png' })
        console.log(step, i, await p.locator('#message h2').innerText(), await p.locator('.won').count())
        await expect.soft(p.locator('#message h2')).toHaveText('Ada gewinnt!', { timeout: 500 })
        await expect.soft(p.locator('.won')).toHaveCount(3, { timeout: 500 })
        await expect
          .soft(p.locator('#world .tag:visible'))
          .toContainText(['Ada', 'Ben', 'Cleo'], { timeout: 500 })
        const heights = await p
          .locator('#world .tag:visible')
          .evaluateAll((tags) => tags.map((tag) => tag.getBoundingClientRect().top))
        expect(heights[0]).toBeLessThan(Math.min(heights[1], heights[2]))
        await expect(p.locator('#scores div').first().locator('.won')).toHaveCount(3)
      }),
    )
  }
  await compare('1-sieg')
  await a.click('#backHome')
  await expect(b.locator('#again')).toBeVisible()
  await compare('2-austritt')
  const d = await enter(browser, baseURL!, 'Dora', 0, code)
  await phase(d, 'end')
  await compare('3-gast')
  await expect(d.locator('#actions')).toContainText('Bei der nächsten Partie bist du dabei')
  await expect(d.locator('#actions')).toBeVisible()
  await expect(d.locator('#scores')).not.toContainText('DU')
  await d.screenshot({ path: dir + 'gast.png' })
  await c.reload()
  await phase(c, 'end')
  await expect(c.locator('#scores')).toContainText('Ada')
  await expect(c.locator('#world .tag:visible')).toContainText(['Ada', 'Ben', 'Cleo'])
  await b.click('#again')
  for (const p of [b, c, d]) {
    await phase(p, 'lobby')
    const s = await state(p)
    expect(s.result).toBeUndefined()
    expect(s.players.map((v: any) => [v.name, v.score])).toEqual([
      ['Ben', 0],
      ['Cleo', 0],
      ['Dora', 0],
    ])
  }
  await Promise.all([a, b, c, d].map((p) => p.close()))
})

test('Rückkehr im Countdown und nach Rundensieg, Duell bis zur Revanche', async ({ browser, baseURL }) => {
  const {
    a,
    others: [b],
  } = await start(browser, baseURL!)
  await phase(a, 'count')
  const before = await state(a)
  await b.goto('about:blank')
  await expect(a.locator('#message')).toContainText('Warte auf Rückkehr')
  await a.screenshot({ path: dir + 'reserviert.png' })
  await b.goto(baseURL!)
  await phase(b, 'count')
  const after = await state(b)
  expect(after.round).toBe(before.round)
  expect(after.mapId).toBe(before.mapId)
  expect(after.players.map((p: any) => [p.x, p.z])).toEqual(before.players.map((p: any) => [p.x, p.z]))
  await fall(b)
  await b.goto('about:blank')
  await expect(a.locator('#message')).toContainText('Warte auf Rückkehr')
  await expect(a.locator('#message')).toContainText('Ada gewinnt!')
  await a.screenshot({ path: dir + 'pause.png' })
  await b.goto(baseURL!)
  await phase(a, 'count')
  expect((await state(a)).round).toBe(2)
  await fall(b)
  await fall(b, 'end')
  await expect(a.locator('.won')).toHaveCount(3)
  await a.click('#again')
  await phase(b, 'lobby')
  expect((await state(b)).round).toBe(0)
  await a.close()
  await b.close()
})

test('Ausfall im Griff friert Spiel und Eingaben ein, bewusstes Verlassen beendet das Duell', async ({
  browser,
  baseURL,
}) => {
  const {
    a,
    others: [b],
  } = await start(browser, baseURL!)
  await phase(a, 'play')
  await a.keyboard.down('e')
  await Promise.all([a.keyboard.down('s'), a.keyboard.down('d'), b.keyboard.down('w'), b.keyboard.down('a')])
  await b.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].holding === 1)
  await a.goto('about:blank')
  await expect(b.locator('#message')).toContainText('Warte auf Rückkehr')
  const frozen = await state(b)
  expect(frozen.host).toBe(1)
  expect(frozen.players[0].holding).toBe(-1)
  expect(frozen.players[1].held).toBe(-1)
  await b.waitForTimeout(700)
  const later = await state(b)
  expect(later.pause).toBeLessThan(frozen.pause)
  expect(later.players).toEqual(frozen.players)
  expect(later.time).toBe(frozen.time)
  await a.goto(baseURL!)
  await phase(b, 'count')
  expect((await state(b)).time).toBe(frozen.time)
  await phase(b, 'play')
  await b.waitForTimeout(600)
  const next = await state(b)
  expect(next.round).toBe(1)
  expect(Math.abs(next.players[1].vx)).toBeLessThan(0.05)
  await b.click('#exit')
  await b.click('#leave')
  await expect(a.locator('#lobby')).toContainText('verlassen')
  await a.close()
  await b.close()
})

test('Austritt während der Auswertung ändert weder Sieger noch Punkte', async ({ browser, baseURL }) => {
  const { a, others, pages } = await start(browser, baseURL!, 3)
  await Promise.all(others.map((p) => fall(p)))
  await a.click('#exit')
  await a.click('#leave')
  for (const p of others) {
    await expect(p.locator('#message')).toContainText('Ada gewinnt!')
    await expect(p.locator('.won')).toHaveCount(1)
  }
  await phase(others[0], 'play')
  expect((await state(others[0])).players).toHaveLength(2)
  await Promise.all(pages.map((p) => p.close()))
})

test('Drei Spieler, Ausfall der Leitung, zwei aktive Spieler und gleichzeitiger Absturz', async ({
  browser,
  baseURL,
}) => {
  const {
    a,
    others: [b, c],
  } = await start(browser, baseURL!, 3)
  await phase(a, 'play')
  await a.goto('about:blank')
  await expect.poll(async () => (await state(b)).host).toBe(1)
  await expect(b.locator('#alive')).toHaveText('2 aktiv')
  await a.goto(baseURL!)
  await phase(a, 'play')
  await expect(a.locator('#actions')).toContainText('schaust zu')
  await expect(a.locator('#alive')).toHaveText('2 aktiv')
  // Both remaining spawn slabs fall at 44 seconds in the first layout.
  await b.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.phase === 'score', null, {
    timeout: 53000,
  })
  await expect(c.locator('#message')).toContainText('Unentschieden')
  await expect(c.locator('.won')).toHaveCount(0)
  await c.screenshot({ path: dir + 'unentschieden.png' })
  await Promise.all([a, b, c].map((p) => p.close()))
})
