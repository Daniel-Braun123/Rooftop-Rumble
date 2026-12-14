import { browser, fixture, errors, out, save } from './probe.mjs'
import { newMaps } from '../src/game/maps.ts'
import assert from 'node:assert/strict'
try {
  const p = await fixture()
  const rows = []
  for (const [map, v] of Object.entries(newMaps)) {
    for (const c of v.covers.filter((c) => c.x < 0 && c.z > 0)) {
      const result = await p.evaluate(
        async ({ map, c }) => {
          const players = [
            { x: c.x, y: c.y, z: c.z - c.d / 2 - 0.395 },
            { x: 1, y: 0, z: 0 },
          ]
          place(map, players, 5)
          await window.frames(4)
          const scene = actors[0].scene
          let obj
          scene.traverseVisible((m) => {
            if (
              m.isMesh &&
              m.position.x === c.x &&
              m.position.z === c.z &&
              m.position.y === c.y &&
              m.castShadow
            )
              obj = m
          })
          const parts = () => [obj, ...obj.children].map((m) => m.material.opacity)
          const faded = parts()
          place(
            map,
            [
              { x: -7, y: 0, z: 4 },
              { x: 6, y: 0, z: -5 },
            ],
            5,
          )
          await window.frames(4)
          const lit = obj.children[0]?.material.color.getHex()
          const opaque = parts()
          place(
            map,
            [
              { x: -7, y: 0, z: 4 },
              { x: 6, y: 0, z: -5 },
            ],
            3,
          )
          await window.frames(4)
          return {
            map,
            level: c.y,
            opaque,
            faded,
            lit,
            off: obj.children[0]?.material.color.getHex(),
            shadow: obj.castShadow && obj.receiveShadow,
          }
        },
        { map, c },
      )
      console.log(result)
      rows.push(result)
      assert.ok(result.shadow && result.opaque.every((x) => x === 1) && result.faded.every((x) => x < 0.2))
      if (map === 'radar') assert.notEqual(result.lit, result.off)
    }
  }
  await p.setViewportSize({ width: 980, height: 740 })
  const check = await p.evaluate(async () => {
    const players = [
      { name: 'WWWMaximilianW', x: -0.4, z: 3, y: 3.76, held: 1, grip: 0.34 },
      { x: 0.46, y: 3.6, z: 3, holding: 0, grip: 0.34 },
      { x: 0.46, z: 3, y: 0 },
      { x: 1.55, y: 3.6, z: 3 },
    ]
    place('parkdeck', players, 9.5)
    await window.frames(8)
    const tags = [...document.querySelectorAll('.tag')].map((e) => e.getBoundingClientRect())
    const boxes = [...document.querySelectorAll('#warning,.clock,#variant,.standings')].map((e) =>
      e.getBoundingClientRect(),
    )
    const overlaps = tags.some((r, i) =>
      [...boxes, ...tags.slice(i + 1)].some(
        (b) => r.left < b.right && r.right > b.left && r.bottom > b.top && r.top < b.bottom,
      ),
    )
    const hidden = actors.some((a) =>
      a.limbs.some((l) => {
        const v = l.hand.position.clone().setFromMatrixPosition(l.hand.matrixWorld).project(view.camera)
        const x = ((1 + v.x) * innerWidth) / 2,
          y = ((1 - v.y) * innerHeight) / 2
        return tags.some((t) => t.left < x && t.right > x && t.top < y && t.bottom > y)
      }),
    )
    return { tags, overlaps, hidden, hint: document.querySelector('.tag.mine small').textContent }
  })
  await p.screenshot({ path: out + 'befreiung.png' })
  console.log(check)
  assert.ok(!check.overlaps && !check.hidden && check.hint.includes('Befreien'))
  const focus = await p.evaluate(() => {
    place('parkdeck', [
      { x: -0.5, z: 3, y: 3.6 },
      { x: 0.5, z: 3, y: 3.6 },
    ])
    const f = __ROOF_DEV__.freeze(0, 2)
    const samples = []
    for (let i = 0; i < 80; i++) {
      view.draw(f, 0, 1 / 60, 4, true, {})
      samples.push(view.framing().focus)
    }
    return Math.max(...samples)
  })
  assert.equal(focus, 0)
  save('sicht', { rows, check, focus, errors })
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
