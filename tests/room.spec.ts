import { PNG } from 'pngjs'
import { test, expect, type Page } from '@playwright/test'
const phase = (p: Page, expected: string) =>
  p.waitForFunction((v) => (window as any).__THREE_GAME_DIAGNOSTICS__.state?.phase === v, expected, {
    timeout: 14500,
  })
test('Vier getrennte Sitzungen, drei Runden und Revanche', async ({ browser, baseURL }) => {
  const pages = await Promise.all(
    [0, 1, 2, 3].map(() => browser.newPage({ viewport: { width: 1024, height: 670 } })),
  )
  const errors: string[] = []
  const all = (fn: (p: Page, i: number) => Promise<unknown>) => Promise.all(pages.map(fn))
  try {
    await all(async (p) => {
      p.on('pageerror', (e) => errors.push(e.message))
      p.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      await p.goto(baseURL!)
      await expect(p.locator('#connection')).toContainText('online')
    })
    const host = pages[0]
    await host.click('#create')
    await host.fill('#name', 'Alex')
    await host.click('#setup button.hot')
    const code = await host.locator('.roomcode').innerText()
    expect(code).toMatch(/^[A-Z2-9]{6}$/)
    const invite = host.locator('#room-invite')
    const hasLan = await invite.count()
    const roomUrl = hasLan ? await invite.inputValue() : baseURL + '/?room=' + code
    const guestUrl = new URL(roomUrl)
    expect(guestUrl.searchParams.get('room')).toBe(code)
    if (hasLan) expect(['localhost', '127.0.0.1', '[::1]']).not.toContain(guestUrl.hostname)
    await all(async (p, i) => {
      if (!i) return
      if (i === 1) await p.goto(roomUrl)
      else {
        await p.goto(guestUrl.origin)
        await p.click('#join')
        await p.fill('#code', code)
      }
      await p.fill('#name', ['Alex', 'Nick', 'Kai', 'Kim'][i])
      await p.click('[data-skin="' + i + '"]')
      await p.click('#setup button.hot')
      await expect(p.locator('.roomcode')).toHaveText(code)
    })
    await pages[2].reload()
    await expect(pages[2].locator('.roomcode')).toHaveText(code)
    await all(async (p) => {
      await expect(p.locator('.seat .portrait')).toHaveCount(4)
      await p.click('#ready')
    })
    await expect(host.locator('#ready')).toHaveText('Partie starten')
    await host.screenshot({ path: 'artifacts/spieltest-2/lobby.png' })
    expect(new Set(PNG.sync.read(await host.locator('canvas').screenshot()).data).size).toBeGreaterThan(90)
    await host.click('#ready')
    for (let r = 1; r <= 3; r++) {
      await all((p) => phase(p, 'play'))
      await all(async (p) => {
        await expect(p.locator('#alive')).toHaveText('4 aktiv')
      })
      await all(async (p, i) => {
        if (!i) return
        const dir = await p.evaluate(() => {
          const { state, id } = (window as any).__THREE_GAME_DIAGNOSTICS__
          return state.players.find((v: any) => v.id === id).x > 0 ? 'd' : 'a'
        })
        await p.keyboard.down(dir)
        await phase(p, r === 3 ? 'end' : 'score')
        await p.keyboard.up(dir)
      })
      await all(async (p) => {
        await expect(p.locator('#message')).toContainText('Alex gewinnt')
        await expect(p.locator('#scores .won')).toHaveCount(r)
      })
    }
    await host.screenshot({ path: 'artifacts/spieltest-2/victory.png' })
    expect(new Set(PNG.sync.read(await host.locator('canvas').screenshot()).data).size).toBeGreaterThan(90)
    await pages[2].reload()
    await phase(pages[2], 'end')
    await expect(pages[2].locator('#scores .won')).toHaveCount(3)
    await host.click('#again')
    await all(async (p) => {
      await expect(p.locator('#lobby')).toBeVisible()
      await expect(p.locator('.roomcode')).toHaveText(code)
    })
    expect(errors).toEqual([])
  } finally {
    await all((p) => p.close())
  }
})
