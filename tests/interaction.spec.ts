import { test, expect } from '@playwright/test'
test('Pfeiltasten und WASD lassen sich diagonal und abwechselnd verwenden', async ({ page }) => {
  await page.goto('/')
  await page.click('#practice')
  await page.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state?.phase === 'play')
  const moving = (x: number, z: number) =>
    page.waitForFunction(
      ([x, z]) => {
        const p = (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0]
        return Math.abs(p.vx - x) < 0.3 && Math.abs(p.vz - z) < 0.3
      },
      [x, z],
      { timeout: 2000 },
    )
  const diagonal = 6.5 / Math.SQRT2
  await page.keyboard.down('ArrowLeft')
  await page.keyboard.down('ArrowUp')
  await moving(-diagonal, -diagonal)
  await page.keyboard.up('ArrowLeft')
  await page.keyboard.up('ArrowUp')
  await page.keyboard.down('ArrowRight')
  await page.keyboard.down('ArrowDown')
  await moving(diagonal, diagonal)
  await page.keyboard.down('d')
  await page.keyboard.up('ArrowRight')
  await page.keyboard.up('ArrowDown')
  await moving(6.5, 0)
  await page.keyboard.up('d')
  await moving(0, 0)
})

test('Eine als Sprungtaste belegte Pfeiltaste bewegt die Figur nicht zusätzlich', async ({ page }) => {
  await page.goto('/')
  await page.click('#settings')
  await page.click('#bind-jump')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Escape')
  await page.click('#practice')
  await page.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state?.phase === 'play')
  await page.keyboard.down('ArrowUp')
  await page.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].y > 0.5)
  expect(await page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].vz)).toBe(0)
  await page.keyboard.up('ArrowUp')
})

test('Greifen, Werfen und erster Einsturz über zwei Browser', async ({ page: a, browser, baseURL }) => {
  const b = await browser.newPage({ viewport: { width: 960, height: 640 } })
  const ps = [a, b]
  try {
    await Promise.all(ps.map((p) => p.goto(baseURL!)))
    await a.click('#create')
    await a.click('button.hot[type=submit],#setup .hot')
    const code = await a.locator('.roomcode').innerText()
    await b.click('#join')
    await b.fill('#code', code)
    await b.click('#setup .hot')
    await Promise.all(ps.map((p) => p.click('#ready')))
    await expect(a.locator('#ready')).toHaveText('Partie starten')
    await a.click('#ready')
    await a.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.time > 2)
    await a.keyboard.down('e')
    await Promise.all([
      a.keyboard.down('d'),
      a.keyboard.down('s'),
      b.keyboard.down('a'),
      b.keyboard.down('w'),
    ])
    await a.waitForFunction(
      () => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].holding >= 0,
      null,
      { timeout: 5000 },
    )
    await Promise.all([a.keyboard.up('d'), a.keyboard.up('s'), b.keyboard.up('a'), b.keyboard.up('w')])
    await expect(b.locator('#actions')).toContainText(/Gleich befreien|Jetzt befreien|Festgehalten/)
    await expect(a.locator('#actions')).toContainText('Werfen!')
    await expect(a.locator('.tag.mine.ready small')).toHaveText('F · Wurf')
    const checkView = async (p: typeof a) =>
      p.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.framing)
    await expect.poll(async () => (await checkView(a)).focus).toBeGreaterThan(0.1)
    for (const p of ps) expect((await checkView(p)).within).toEqual([true, true])
    await a.keyboard.press('f')
    await a.keyboard.up('e')
    await Promise.all(
      ps.map((p) =>
        p.waitForFunction(
          () => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[1].action === 'hit',
          null,
          { timeout: 2000 },
        ),
      ),
    )
    await a.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.ragdolls > 0, null, {
      timeout: 2500,
    })
    await a.waitForTimeout(170)
    for (const p of ps) expect((await checkView(p)).within).toEqual([true, true])
    expect((await checkView(a)).focus).toBeLessThan(0.25)
    await a.screenshot({ path: 'artifacts/spieltest-3/throw.png' })
    await expect(a.locator('#warning')).toContainText('Einsturz', { timeout: 14000 })
    await a.screenshot({ path: 'artifacts/spieltest-3/warning.png' })
    await a.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.time > 13.5)
    await a.screenshot({ path: 'artifacts/spieltest-3/collapse.png' })
    await a.click('#exit')
    await a.click('#leave')
    await expect(b.locator('#lobby')).toBeVisible()
  } finally {
    await b.close()
  }
})

test('Eigene Sprungtaste am Helm und Hochziehen mit reduzierter Bewegung', async ({
  page,
  browser,
  baseURL,
}) => {
  const guest = await browser.newPage()
  try {
    await Promise.all([page.goto(baseURL!), guest.goto(baseURL!)])
    await page.click('#settings')
    await page.locator('#reduce').check()
    await page.click('#bind-jump')
    await page.keyboard.press('q')
    await page.keyboard.press('Escape')
    await page.click('#create')
    await page.click('#setup .hot')
    const code = await page.locator('.roomcode').innerText()
    await guest.click('#join')
    await guest.fill('#code', code)
    await guest.click('#setup .hot')
    await Promise.all([page.click('#ready'), guest.click('#ready')])
    await expect(page.locator('#ready')).toHaveText('Partie starten')
    await page.click('#ready')
    await page.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.phase === 'play')
    await page.keyboard.down('e')
    await page.keyboard.down('a')
    await expect(page.locator('.tag.mine small')).toHaveText('Q ↑')
    await page.keyboard.up('a')
    await expect(page.locator('.tag.mine progress')).toBeVisible()
    await page.keyboard.press('q')
    await page.keyboard.up('e')
    await page.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].grabs === 1)
    await expect(page.locator('.tag.mine small')).toBeHidden()
  } finally {
    await guest.close()
  }
})

test('Ausweichen, Aufprall und Parade mit den Standardtasten', async ({ page }) => {
  await page.goto('/')
  await page.click('#practice')
  await page.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state?.phase === 'play')
  await page.keyboard.down('d')
  await page.keyboard.press('Shift')
  await page.waitForFunction(
    () => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].action === 'dash',
  )
  await page.keyboard.up('d')
  await expect(page.locator('#combat .spent')).toHaveCount(1)
  await page.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].dash === 0)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].y > 0.55)
  await page.keyboard.press('f')
  await page.waitForFunction(
    () => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].action === 'slam',
  )
  await expect(page.locator('#combat .spent')).toHaveCount(2)
  await page.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].dodgeCD === 0)
  await page.keyboard.press('Shift')
  await page.waitForFunction(
    () => (window as any).__THREE_GAME_DIAGNOSTICS__.state.players[0].action === 'brace',
  )
  await expect(page.locator('#combat .spent').first()).toContainText('Abwehr')
})
