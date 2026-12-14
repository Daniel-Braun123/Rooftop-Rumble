import { browser, save, fixture, errors, out } from './probe.mjs'
import { newMaps } from '../src/game/maps.ts'
import assert from 'node:assert/strict'
try {
  const p = await fixture()
  const shot = async (name) => {
    await p.waitForTimeout(140)
    await p.screenshot({ path: out + name + '.png' })
  }
  const place = (...args) => p.evaluate((args) => window.place(...args), args)
  const data = {}
  const crew = [-3.3, -1.1, 1.1, 3.3].map((x) => ({ x, y: 3.6, z: 5.84 }))
  for (const [width, height] of [
    [1280, 720],
    [1920, 1080],
    [980, 740],
  ]) {
    await p.setViewportSize({ width, height })
    for (const [name, players] of Object.entries({
      griff: [
        { x: -0.43, z: 3, y: 3.6, dx: 1, dz: 0, holding: 1, grip: 1.12 },
        { x: 0.43, z: 3, y: 3.76, dx: -1, dz: 0, held: 0, grip: 1.12 },
      ],
      wurf: [
        { x: -0.43, z: 3, y: 3.6, dx: 1, dz: 0, action: 'power', flash: 0.105 },
        {
          x: 2.35,
          z: 3,
          y: 4.46,
          dx: -1,
          dz: 0,
          action: 'hit',
          impact: 'power',
          stun: 0.46,
          vx: 11,
          vy: 2.25,
          impulse: 1,
        },
      ],
      rettung: [
        { x: 4.82, z: 3, y: 3.6, dx: 1, dz: 0, holding: 1, pull: 0.34 },
        { x: 5.99, z: 3, y: 2.28, dx: -1, dz: 0, held: 0, hang: 1.42, edgeX: 5.68, edgeZ: 3, edgeY: 3.6 },
      ],
      eng: crew.map((v, i) => ({
        ...v,
        name: ['MaximilianTest', 'WWWWWWWWWWWWWW', 'Sonnenschein42', 'KameraPilot123'][i],
        x: i < 2 ? 0 : i === 2 ? -1 : 1,
        y: i === 0 ? 0 : 3.6,
        z: 4,
        ...(i === 1 ? { held: 2, grip: 0.34 } : i === 2 ? { holding: 1, grip: 0.34 } : {}),
      })),
    })) {
      await place('parkdeck', players)
      const sample = await p.evaluate(() => window.frames(112))
      data[name + width] = sample.at(-1)
      await shot(name + '-' + width)
    }
  }
  await p.setViewportSize({ width: 1280, height: 720 })
  for (const [map, at] of Object.entries({ werft: 11, parkdeck: 10.5, frachtkai: 13, radar: 11 })) {
    const players = [
      [-7, -4],
      [7, -4],
      [7, 4],
      [-7, 4],
    ].map(([x, z]) => ({ x: map === 'radar' ? x * 0.65 : x, z }))
    for (const t of [
      at - 1,
      at + 1.5,
      ...(map === 'frachtkai' ? [25, 28] : []),
      ...(map === 'radar' ? [5] : []),
    ]) {
      await place(map, players, t)
      await shot(map + '-' + t)
    }
  }
  const hide = await p.addStyleTag({ content: '.tag,#hud,header,footer{visibility:hidden}' })
  for (const [id, map] of Object.entries(newMaps)) {
    const c = map.covers.at(-1)
    await place(
      id,
      [
        { x: -3, z: -3, y: 0 },
        { x: 1, z: -2, y: 0 },
      ],
      5,
    )
    await p.evaluate((c) => {
      const render = view.renderer.render.bind(view.renderer)
      window.restore = () => (view.renderer.render = render)
      view.renderer.render = (scene, camera) => {
        const close = camera.clone()
        close.position.set(c.x + 3.1, c.y + 3.45, c.z + 4.45)
        close.lookAt(c.x, c.y + 0.82, c.z)
        render(scene, close)
      }
    }, c)
    await shot(id + '-detail')
    await p.evaluate(() => window.restore())
  }

  for (const angle of [0, Math.PI, Math.PI / 2]) {
    await place(
      'parkdeck',
      crew.map((v) => ({ ...v, dz: Math.cos(angle), dx: Math.sin(angle) })),
    )
    await p.evaluate(() => window.frames(8))
    await shot('crew-' + Math.round(angle))
  }
  await p.evaluate(() => {
    for (const a of window.actors)
      a.root.traverse((m) => {
        if (m.isMesh) {
          m.material = m.material.clone()
          m.material.map = null
          m.material.vertexColors = false
          m.material.color.set('#dde2e4')
        }
      })
  })
  for (const angle of [0, Math.PI]) {
    await place(
      'parkdeck',
      crew.map((v) => ({ ...v, dz: Math.cos(angle), dx: Math.sin(angle) })),
    )
    await p.evaluate(() => window.frames(8))
    await shot('neutral-' + Math.round(angle))
  }
  await hide.evaluate((el) => el.remove())
  save('kamera', data)
  console.log(data, errors)
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
