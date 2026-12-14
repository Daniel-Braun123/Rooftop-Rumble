import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { mapIds } from '../src/game/maps.ts'
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const log = []
mkdirSync('artifacts/spieltest-3', { recursive: true })
const output = 'artifacts/spieltest-3/' + (process.env.RUN || 'nachher') + '.json'
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  p.on('pageerror', console.error)
  await p.goto(process.env.URL || 'http://localhost:5188')
  await p.waitForFunction(() => window.__THREE_GAME_DIAGNOSTICS__)
  const device = await p.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2')
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  })
  console.log(device)
  for (const id of mapIds) {
    await p.selectOption('#map', id)
    await p.click('#practice')
    await p.waitForFunction((id) => window.__THREE_GAME_DIAGNOSTICS__?.state?.mapId === id, id)
    const results = await p.evaluate(
      () =>
        new Promise((resolve) => {
          let prev = 0,
            total = 0,
            runs = 1,
            warm = 0,
            waiting = 0,
            draws = 0
          const samples = []
          function run(now) {
            const { state: s, render, quality } = window.__THREE_GAME_DIAGNOSTICS__
            if (s.phase === 'play' && s.players.every((p) => p.alive)) {
              if (prev) {
                if (warm > 3000) {
                  samples.push(now - prev)
                  total += now - prev
                  draws += render.calls
                } else warm += now - prev
              }
              prev = now
            } else {
              prev = 0
              if (now > waiting && ['play', 'score'].includes(s.phase)) {
                document.querySelector('#repeat').click()
                waiting = now + 2000
                runs++
              }
            }
            if (total < 30500) requestAnimationFrame(run)
            else {
              samples.sort((a, b) => a - b)
              resolve({
                quality,
                css: [innerWidth, innerHeight],
                dpr: devicePixelRatio,
                canvas: document.querySelector('canvas').width,
                runs,
                frames: samples.length,
                ms: total,
                fps: (samples.length * 1000) / total,
                p95: samples[Math.ceil(samples.length * 0.95) - 1],
                calls: draws / samples.length,
              })
            }
          }
          requestAnimationFrame(run)
        }),
    )
    log.push({ map: id, browser: 'Chrome ' + b.version(), device, ...results })
    console.log(id, results)
    writeFileSync(output, JSON.stringify(log, null, 2))
    await p.click('#exit')
    await p.click('#leave')
  }
  const memory = []
  for (let i = 0; i < 11; i++) {
    const id = mapIds[i % mapIds.length]
    await p.selectOption('#map', id)
    await p.click('#practice')
    await p.waitForFunction((id) => window.__THREE_GAME_DIAGNOSTICS__?.state?.mapId === id, id)
    await p.waitForTimeout(500)
    memory.push(await p.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.memory))
    await p.click('#exit')
    await p.click('#leave')
  }
  writeFileSync(output, JSON.stringify({ log, memory }, null, 2))
} finally {
  await b.close()
}
