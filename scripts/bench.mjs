import { browser, save, fixture, errors } from './probe.mjs'
import { mapIds } from '../src/game/maps.ts'
import { room, player, tick, resetRound } from '../src/game/arena.ts'
try {
  const p = await fixture()
  await p.setViewportSize({ width: 1920, height: 1080 })
  const result = await p.evaluate(() => {
    const gl = view.renderer.getContext(),
      info = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      gpu: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
      version: navigator.userAgent,
      dpr: devicePixelRatio,
      quality: window.__THREE_GAME_DIAGNOSTICS__.quality,
      maps: {},
    }
  })
  for (const selected of mapIds) {
    const s = Object.assign(room('TEST', 0, true), { selected, level: 'normal' })
    s.players = [0, 1, 2, 3].map((i) => player(i, 'Bot' + i, true))
    resetRound(s)
    s.phase = 'play'
    const sequence = []
    for (let i = 0; i < 180; i++) {
      tick(s, new Map())
      if (s.players.some((p) => !p.alive)) break
      if (i % 3 === 0) sequence.push(structuredClone(s))
    }
    result.maps[selected] = await p.evaluate(async (frames) => {
      window.replay = true
      const f = window.__ROOF_DEV__.freeze(0, 0)
      const samples = []
      let last = 0,
        start = 0
      do {
        const now = await new Promise(requestAnimationFrame)
        start ||= now
        const t = now - start
        if (t > 2000)
          samples.push([now - last, view.renderer.info.render.calls, view.renderer.info.render.triangles])
        last = now
        const i = Math.floor(t / 50) % frames.length
        if (f.time !== frames[i].time) {
          Object.assign(f, frames[i])
          window.__ROOF_DEV__.freeze(0, f.time)
        }
      } while (last - start < 9000)
      return samples
    }, sequence)
    const a = result.maps[selected],
      times = a.map((x) => x[0]).sort((a, b) => a - b)
    console.log(
      selected,
      a.length,
      (1000 * a.length) / times.reduce((a, b) => a + b),
      times[Math.ceil(0.95 * a.length) - 1],
      a.reduce((n, x) => n + x[1], 0) / a.length,
      result.gpu,
    )
    save('leistung', result)
  }
  console.log(errors)
} finally {
  await browser.close()
}
