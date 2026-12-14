import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { mapIds } from '../src/game/maps.ts'

const root = 'artifacts/spieltest-3/'
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const port = 5213
async function session(map, label, run) {
  const server = spawn(
    process.execPath,
    ['--experimental-strip-types', '--import', './tests/browser-server.mjs', 'server.ts'],
    { env: { ...process.env, PORT: String(port), TEST_MAP: map }, windowsHide: true },
  )
  server.stderr.pipe(process.stderr)
  const dir = root + label + '/'
  mkdirSync(dir, { recursive: true })
  let a, b
  const frames = []
  const errors = []
  try {
    await once(server.stdout, 'data')
    a = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    b = await browser.newPage({ viewport: { width: 920, height: 640 } })
    const state = () => a.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.state)
    const wait = async (fn) => a.waitForFunction(fn, undefined, { timeout: 15000 })
    const time = async (t) =>
      a.waitForFunction((t) => window.__THREE_GAME_DIAGNOSTICS__.state.time >= t, t, { timeout: 14000 })
    const until = async (p, key, fn) => {
      await p.keyboard.down(key)
      try {
        await a.waitForFunction(fn, undefined, { timeout: 4000 })
      } finally {
        await p.keyboard.up(key)
      }
    }
    let zero = 0
    async function shot(name) {
      const s = await state()
      const row = {
        name,
        seconds: s.time,
        wallMs: Math.round(performance.now() - zero),
        phase: s.phase,
        events: s.events,
        players: s.players.map(({ x, y, z, hang, climb, holding, grabs, impact, protectedAt }) => ({
          x,
          y,
          z,
          hang,
          climb,
          holding,
          grabs,
          impact,
          protectedAt,
        })),
      }
      frames.push(row)
      await a.screenshot({ path: dir + name + '.png' })
      console.log(
        label,
        name,
        row.seconds,
        row.players.map((p) => [p.x, p.z, p.hang, p.climb, p.impact]),
      )
    }
    await Promise.all(
      [a, b].map(async (p) => {
        p.on('pageerror', (e) => errors.push(e.message))
        p.on('console', (m) => {
          if (m.type() === 'error') errors.push(m.text())
        })
        // Observe the existing audio graph, without changing simulation or camera.
        await p.addInitScript(() => {
          window.tones = []
          const set = AudioParam.prototype.setValueAtTime
          AudioParam.prototype.setValueAtTime = function (value, when) {
            if ([132, 392, 126, 310, 350].includes(value)) window.tones.push(value)
            return set.call(this, value, when)
          }
        })
        await p.goto('http://127.0.0.1:' + port)
        await p.waitForSelector('#connection.online')
      }),
    )
    await b.click('#sound')
    await b.click('#settings')
    await b.selectOption('#quality', 'low')
    await b.check('#reduce')
    await b.keyboard.press('Escape')
    await a.click('#create')
    await a.fill('#name', 'Ada')
    await a.click('#setup .hot')
    await b.click('#join')
    await b.fill('#code', await a.innerText('.roomcode'))
    await b.fill('#name', 'Ben')
    await b.click('[data-skin="1"]')
    await b.click('#setup .hot')
    await Promise.all([a.click('#ready'), b.click('#ready')])
    await a.waitForFunction(() => document.querySelector('#ready').textContent.includes('starten'))
    await a.click('#ready')
    await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.phase === 'play')
    zero = performance.now()
    assert.equal((await state()).mapId, map)
    await run({ a, b, shot, time, state, wait, until })
    const tones = await a.evaluate(() => window.tones)
    const muted = await b.evaluate(() => window.tones)
    writeFileSync(dir + 'audio.json', JSON.stringify({ tones, muted }, null, 2))
    assert.deepEqual(muted, [])
    assert.deepEqual(
      tones,
      {
        frachtkai: [132, 350, 132, 126, 126, 126],
        radar: [310],
        baustellendach: [132, 350, 132, 392],
        bruch: [132],
        abwehr: [],
      }[label],
    )
    assert.deepEqual(errors, [])
  } catch (e) {
    console.log(
      errors,
      await a?.evaluate(() =>
        window.__THREE_GAME_DIAGNOSTICS__?.state?.players.map(({ x, y, z, hang, action, climb }) => ({
          x,
          y,
          z,
          hang,
          action,
          climb,
        })),
      ),
    )
    await a?.screenshot({ path: dir + 'diagnose.png' })
    throw e
  } finally {
    writeFileSync(dir + 'zeiten.json', JSON.stringify(frames, null, 2))
    await Promise.all([a?.close(), b?.close()])
    server.kill()
    if (server.exitCode === null && !server.signalCode) await once(server, 'exit')
  }
}
const scenarios = {
  frachtkai: async ({ a, shot, until, wait, state }) => {
    await until(a, 's', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].z >= -0.42)
    await until(a, 'd', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].x >= -0.4)
    await a.keyboard.down('e')
    await until(a, 's', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].hang > 0)
    await a.waitForTimeout(280)
    await shot('01-halt')
    await a.keyboard.press('Space')
    await a.waitForTimeout(220)
    await shot('02-aufstieg')
    await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].grabs === 1)
    await shot('03-gerettet')
    await until(a, 's', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].hang > 0)
    await a.waitForTimeout(330)
    await shot('04-kante')
    await a.keyboard.up('e')
    await a.waitForTimeout(260)
    await shot('05-fall')
    await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.phase === 'score')
    await a.waitForTimeout(140)
    await shot('06-gischt')
    await a.waitForTimeout(165)
    await shot('07-schaum')
    assert.equal((await state()).events.filter((e) => e.kind === 'splash').length, 1)
    for (const round of [2, 3]) {
      await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.phase === 'play')
      await until(a, 'd', () => window.__THREE_GAME_DIAGNOSTICS__.state.phase !== 'play')
      assert.equal((await state()).players[1].score, round)
    }
    assert.equal((await state()).phase, 'end')
    await a.waitForSelector('#again')
    await shot('08-finale')
    await a.waitForTimeout(920)
    await shot('09-podium')
    await a.click('#again')
    await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.phase === 'lobby')
  },
  radar: async ({ a, b, shot, until, time, state }) => {
    await until(a, 's', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].z >= -4.1)
    await until(a, 'd', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].x >= -3.85)
    await until(b, 'w', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].z <= -4.29)
    await until(b, 'a', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].x <= -1.96)
    await time(5.44)
    await shot('01-laden')
    await time(6.08)
    await shot('02-start')
    await time(6.55)
    await shot('03-front')
    await time(6.92)
    await Promise.all([shot('04-deckung'), b.screenshot({ path: root + 'radar/sparsam.png' })])
    await time(7.21)
    await shot('05-flanke')
    const s = await state()
    assert.equal(s.players[1].impact, 'pulse')
    assert.ok(s.players[0].protectedAt > 6)
  },
  abwehr: async ({ a, b, shot, until, time, state }) => {
    await until(a, 's', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].z >= -2.85)
    await until(b, 'w', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].z <= 2.85)
    for (const at of [6, 15, 22, 29, 38, 48]) {
      await time(at + 0.45)
      await b.keyboard.press('Space')
      await time(at + 0.67)
      await a.keyboard.press('Shift')
      await time(at + 0.855)
      if (at === 6 || at === 48) await shot('parade-' + at)
      await time(at + 1.25)
      const s = await state()
      assert.equal(s.phase, 'play')
      for (const player of s.players) {
        assert.equal(player.lastWave, at)
        assert.equal(player.impact, '')
        assert.equal(player.protectedAt, -1)
      }
    }
  },
  baustellendach: async ({ a, b, shot, until, wait, state }) => {
    await until(b, 'w', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].z <= -3.58)
    await a.keyboard.down('e')
    await until(a, 'a', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].hang > 0)
    await shot('01-beton')
    await a.waitForTimeout(270)
    await shot('02-halt')
    await a.keyboard.press('Space')
    await a.waitForTimeout(200)
    await shot('03-aufstieg')
    await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].grabs === 1)
    await shot('04-stand')
    await b.keyboard.down('a')
    await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].x < -4)
    await until(a, 'a', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].hang > 0)
    await b.keyboard.down('e')
    await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[1].holding === 0)
    await b.keyboard.up('a')
    await b.keyboard.down('d')
    await shot('05-helfer')
    await a.waitForTimeout(100)
    await shot('06-zug')
    await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].climb > 0)
    await b.keyboard.up('e')
    await a.keyboard.up('e')
    await a.waitForTimeout(85)
    await b.keyboard.up('d')
    await shot('07-stuetze')
    await wait(() => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].grabs === 2)
    await shot('08-oben')
    assert.equal((await state()).players[0].assisted, true)
  },
  bruch: async ({ a, until, time, shot, state }) => {
    await until(a, 'a', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].x <= -6.3)
    await time(9.7)
    await a.keyboard.down('e')
    await until(a, 'w', () => window.__THREE_GAME_DIAGNOSTICS__.state.players[0].hang > 0)
    await shot('01-halt')
    await time(11.65)
    await a.keyboard.press('Space')
    await a.keyboard.up('e')
    await a.waitForTimeout(120)
    assert.ok((await state()).players[0].climb > 0)
    await shot('02-zug')
    await time(12.14)
    await shot('03-bruch')
    const s = await state()
    assert.equal(s.players[0].climb, 0)
    assert.equal(s.players[0].grabs, 0)
    assert.equal(s.events.length, 0)
  },
}
try {
  for (const name of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(scenarios)) {
    const map = name === 'bruch' ? 'baustellendach' : name === 'abwehr' ? 'radar' : name
    assert.ok(mapIds.includes(map))
    await session(map, name, scenarios[name])
  }
} finally {
  await browser.close()
}
