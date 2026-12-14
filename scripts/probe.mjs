import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
export const mode = process.argv[2] || 'nachher'
export const out = 'artifacts/spieltest-2/' + mode + '/'
mkdirSync(out, { recursive: true })
export const url = process.env.URL || 'http://127.0.0.1:' + (mode === 'vorher' ? 5216 : 5217)
export const save = (file, data) => writeFileSync(out + file + '.json', JSON.stringify(data, null, 2))
export const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
})
export const errors = []
export async function probe(options = {}) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options })
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.error(m.text())
    }
  })
  // Expose the actual scene graph in the test browser only, after Vite transpilation.
  for (const path of ['main', 'entities/runner'])
    await p.route('**/src/' + path + '.ts*', async (route) => {
      const response = await route.fetch()
      const body = (await response.text())
        .replace('frozen ? 0 : delta', 'frozen && !window.replay ? 0 : delta')
        .replace('view = createScene();', 'view = window.view = createScene();')
        .replace(
          'tag.className = "tag";',
          '(window.actors??=[])[id]={...model,ring,arrow,scene};tag.className="tag";',
        )
        .replace('function update(s) {', 'function update(s) { window.onState?.(s);')
      await route.fulfill({ response, body })
    })
  return p
}
export async function fixture() {
  const p = await probe()
  await p.goto(url)
  await p.selectOption('#map', 'baustellendach')
  await p.click('#practice')
  await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__.state?.phase === 'count')
  await p.evaluate(() => {
    const f = window.__ROOF_DEV__.freeze(0, 2)
    const base = structuredClone(f)
    window.place = (map, players, time = 3) => {
      Object.assign(f, structuredClone(base), { mapId: map, code: Math.random().toString(), training: false })
      f.players = players.map((v, i) =>
        Object.assign(f.players[i], { name: ['Mika', 'Juno', 'Bo', 'Lou'][i], dx: 0, dz: 1 }, v),
      )
      window.__ROOF_DEV__.freeze(0, time)
    }
    window.frames = async (n) => {
      const c = window.view.camera,
        r = window.view.renderer
      const series = []
      for (let i = 0; i < n; i++) {
        window.view.draw(f, 0, 1 / 60, 4, false, { jump: 'Leertaste', push: 'F', grab: 'E' })
        const a = window.actors[0].root.position.clone()
        series.push({
          height:
            (Math.abs(a.clone().project(c).y - a.clone().add({ x: 0, y: 2.55, z: 0 }).project(c).y) *
              innerHeight) /
            2,
          camera: c.position.toArray(),
        })
        if (i % 4 === 0) await new Promise(requestAnimationFrame)
      }
      return series
    }
  })
  return p
}
