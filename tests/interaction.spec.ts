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
    await expect(a.locator('#warning')).toContainText('Einsturz', { timeout: 14000 })
    await a.screenshot({ path: 'artifacts/warning.png' })
    await a.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.time > 16.5)
    await a.screenshot({ path: 'artifacts/collapse.png' })
    await a.click('#exit')
    await a.click('#leave')
    await expect(b.locator('#lobby')).toBeVisible()
  } finally {
    await b.close()
  }
})
