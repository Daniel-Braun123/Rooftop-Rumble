import { browser, fixture, save, out } from './probe.mjs'
import assert from 'node:assert/strict'
try {
  const p = await fixture()
  await p.addStyleTag({ content: '.tag,#hud,header,footer{visibility:hidden}' })
  const samples = await p.evaluate(async () => {
    place(
      'parkdeck',
      [-3.3, -1.1, 1.1, 3.3].map((x) => ({ x, y: 3.6, z: 5.84 })),
    )
    const f = __ROOF_DEV__.freeze(0, 2)
    const draw = () => view.draw(f, 0, 1 / 60, 4, false, {})
    const sample = () => {
      const [m, j, b, l] = actors
      return {
        hip: m.hips.position.y,
        bag: m.gear.rotation.z,
        shoulder: j.body.rotation.z,
        hood: b.hood.rotation.y,
        pack: l.gear.position.y,
        antenna: l.antenna.rotation.z,
      }
    }
    draw()
    const [m, j, b, l] = f.players
    Object.assign(m, { vx: 6.5, dx: 1, dz: 0 })
    Object.assign(l, { vy: -9, y: 3.75 })
    for (let i = 0; i < 10; i++) draw()
    const start = sample()
    Object.assign(m, { vx: 0, dx: -1 })
    Object.assign(j, { holding: 0, grip: 1.1 })
    Object.assign(b, { dx: 1, dz: 0, stun: 0.3 })
    Object.assign(l, { vy: 0, y: 3.6 })
    const rows = []
    for (let i = 0; i < 45; i++) {
      draw()
      rows.push(sample())
    }
    return { start, rows }
  })
  const { start, rows } = samples
  save('posen', samples)
  console.log(start, rows[4], rows.at(-1))
  assert.ok(rows[4].hip < start.hip && Math.abs(rows[4].bag - start.bag) > 0.003)
  assert.ok(rows[4].shoulder > 0.2 && Math.abs(rows[4].hood) > 0.05)
  assert.ok(rows[4].pack < 0.32 && Math.abs(rows[4].antenna) > 0.12)
  assert.ok(Math.abs(rows.at(-1).pack - start.pack) < 0.005)
} finally {
  await browser.close()
}
