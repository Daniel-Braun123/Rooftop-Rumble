import { test, expect } from '@playwright/test'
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
    await a.screenshot({ path: 'artifacts/throw.png' })
    await expect(a.locator('#warning')).toContainText('Einsturz', { timeout: 14000 })
    await a.screenshot({ path: 'artifacts/warning.png' })
    await a.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.time > 13.5)
    await a.screenshot({ path: 'artifacts/collapse.png' })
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
