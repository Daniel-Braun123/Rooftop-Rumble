import { test, expect } from '@playwright/test'
import { PNG } from 'pngjs'
test('Menü, Training, Steuerung und Rückkehr', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('/')
  await expect(page.locator('#connection')).toContainText('Server online')
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'artifacts/spieltest-3/menu.png' })
  await page.click('#create')
  await page.screenshot({ path: 'artifacts/spieltest-3/crew.png' })
  await page.keyboard.press('Escape')
  await page.click('#practice')
  await page.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state?.phase === 'play')
  await expect(page.locator('#alive')).toHaveText('4 aktiv')
  const state = () => page.evaluate(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state)
  const start = await state()
  await page.keyboard.down('d')
  await page.waitForTimeout(380)
  await page.keyboard.up('d')
  expect((await state()).players[0].x).toBeGreaterThan(start.players[0].x + 0.2)
  await page.keyboard.press('Space')
  await expect.poll(async () => (await state()).players[0].y).toBeGreaterThan(0.2)
  await page.screenshot({ path: 'artifacts/spieltest-3/game.png' })
  const png = PNG.sync.read(await page.locator('canvas').screenshot())
  expect(new Set(png.data).size).toBeGreaterThan(90)
  await page.keyboard.down('w')
  await expect(page.locator('#retry')).toBeVisible({ timeout: 6000 })
  await page.keyboard.up('w')
  await page.click('#retry')
  await expect(page.locator('#variant')).toHaveText('Baustellendach · Druckwelle')
  await expect(page.locator('#warning')).toContainText('Druckwelle', { timeout: 11000 })
  await page.waitForFunction(() => (window as any).__THREE_GAME_DIAGNOSTICS__.state.time > 6.6)
  await page.screenshot({ path: 'artifacts/spieltest-3/pulse.png' })
  await page.click('#exit')
  await page.click('#leave')
  await expect(page.locator('#home')).toBeVisible()
  expect(errors).toEqual([])
})

test('F1 erklärt die aktive Arena und respektiert deaktivierte Trainingshinweise', async ({ page }) => {
  await page.goto('/')
  await page.click('#settings')
  await page.uncheck('#tips')
  await page.keyboard.press('Escape')
  for (const [map, topic] of [
    ['radar', 'Schaltschrank'],
    ['frachtkai', 'hintere Brücke'],
    ['baustellendach', 'Sprungtuch'],
  ]) {
    await page.selectOption('#map', map)
    await page.click('#practice')
    await page.waitForFunction(() => !!(window as any).__THREE_GAME_DIAGNOSTICS__.state)
    await page.keyboard.press('F1')
    await expect(page.locator('#content')).toContainText(topic)
    if (map !== 'baustellendach') await expect(page.locator('#content')).not.toContainText('Sprungtuch')
    await page.keyboard.press('Escape')
    await page.click('#exit')
    await page.click('#leave')
  }
  await page.click('#settings')
  await expect(page.locator('#tips')).not.toBeChecked()
})
