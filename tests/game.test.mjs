import { Group, Vector3 } from 'three'
import { legSolver, stepForward, stepLift } from '../src/entities/gait.ts'
import { ragdoll } from '../src/entities/ragdoll.ts'
import { layout, mode, waves, duration, isGrounded, coversFor, spawnsFor } from '../src/game/rounds.ts'
import { allMapIds, coverRadius, hitsCover, mapIds, newMaps } from '../src/game/maps.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  tick,
  room,
  player,
  resetRound,
  initializeRound,
  empty,
  queueInput,
  tiles,
  floor,
} from '../src/game/arena.ts'
function setup() {
  const s = room('SAMPLE', 0)
  const a = player(0, 'Mika'),
    b = player(1, 'Lou')
  s.players = [a, b]
  resetRound(s, () => 0)
  s.phase = 'play'
  s.time = 3
  Object.assign(a, { x: 0, z: 0, dx: 1, dz: 0 })
  Object.assign(b, { x: 1, z: 0, dx: -1, dz: 0 })
  const step = (n = 1, u = {}, v = {}) => {
    for (let i = 0; i < n; i++)
      tick(
        s,
        new Map([
          [0, { ...empty(), ...u }],
          [1, { ...empty(), ...v }],
        ]),
      )
  }
  return { s, a, b, step }
}
test('Werfen, Schutz und erneuter Griff', () => {
  const { a, b, step } = setup()
  step(40, { grab: true })
  assert.equal(b.held, 0)
  step(1, { grab: true, push: true })
  assert.equal(a.holding, -1)
  assert.ok(b.vx > 6)
  step(26)
  assert.ok(b.x > 3.7 && b.guard > 0)
})
test('Konter löst den Griff im Zeitfenster', () => {
  const { a, b, step } = setup()
  step(20, { grab: true })
  step(1, { grab: true }, { jump: true })
  assert.equal(b.held, -1)
  assert.equal(a.holding, -1)
  assert.ok(b.guard > 0)
})
test('Kantenfang mit Aufstieg, dann Sturz und nächste Runde', () => {
  const { s, a, b, step } = setup()
  a.x = 9.94
  step(3, { x: 1, grab: true })
  assert.ok(a.hang > 0)
  step(1, { grab: true, jump: true })
  step(30)
  assert.ok(a.x < 10 && a.y === 0)
  step(60, { x: 1 })
  assert.equal(s.phase, 'score')
  assert.equal(b.score, 1)
  step(305)
  assert.equal(s.phase, 'count')
  assert.equal(s.round, 2)
  assert.equal(a.alive, true)
})
test('Retten per Rückwärtslaufen', () => {
  const { a, b, step } = setup()
  b.x = 9.98
  a.x = 8.98
  step(2, {}, { x: 1, grab: true })
  assert.ok(b.hang > 0)
  step(1, { grab: true }, { grab: true })
  assert.equal(a.holding, 1)
  step(45, { x: -1, grab: true }, { grab: true })
  step(30)
  assert.equal(b.grabs, 1)
  assert.ok(b.x < 10 && a.alive)
})
test('Warnwellen lassen nur die Mittelplatte stehen', () => {
  for (const [t, count] of [
    [0, 25],
    [12, 21],
    [19, 17],
    [26, 13],
    [33, 9],
    [44, 5],
    [52, 1],
  ])
    assert.equal(tiles.filter((a) => floor(a.x, a.z, t)).length, count)
})
test('Lüftung und Sprungtuch heben ab', () => {
  const { a, b, s, step } = setup()
  a.x = -4
  b.x = 4
  s.time = 7.99
  step()
  assert.ok(a.vy > 11 && b.vy > 9)
})
test('Gleichzeitige Stürze und Zeitlimit geben keinen Punkt', () => {
  const { a, b, s, step } = setup()
  a.y = b.y = -6
  step()
  assert.equal(s.winner, -1)
  assert.equal(s.phase, 'score')
  const other = setup()
  other.s.time = duration - 0.01
  other.step()
  assert.equal(other.s.winner, -1)
  assert.equal(other.s.phase, 'score')
})

test('Kurz nach der Kante ist ein einzelner Absprung möglich', () => {
  const { a, step } = setup()
  Object.assign(a, { x: 9.99, vx: 6.5 })
  step(3, { x: 1 })
  assert.ok(a.y < 0)
  step(1, { jump: true })
  assert.ok(a.vy > 7.5)
  const vy = a.vy
  step(1, { jump: true })
  assert.ok(a.vy < vy)
  const late = setup()
  Object.assign(late.a, { x: 9.99, vx: 6.5 })
  late.step(8, { x: 1 })
  late.step(1, { jump: true })
  assert.ok(late.a.vy < 0)
})

test('Ein knapp vor der Landung gedrückter Sprung bleibt gespeichert', () => {
  const { a, step } = setup()
  Object.assign(a, { y: 0.19, vy: -3.8 })
  step(1, { jump: true })
  step(5)
  assert.ok(a.y > 0 && a.vy > 6)
  const early = setup()
  Object.assign(early.a, { y: 1.9, vy: -3 })
  early.step(1, { jump: true })
  early.step(35)
  assert.equal(early.a.y, 0)
})

test('Ein knapp verfrühter Wurf wartet auf die Freigabe und verfällt beim Loslassen', () => {
  const { a, b, step } = setup()
  step(32, { grab: true })
  step(1, { grab: true, push: true })
  assert.equal(b.held, a.id)
  step(6, { grab: true })
  assert.equal(b.action, 'hit')
  assert.equal(b.held, -1)
  const cancel = setup()
  cancel.step(32, { grab: true })
  cancel.step(1, { grab: true, push: true })
  cancel.step(1)
  cancel.step(8)
  assert.notEqual(cancel.b.action, 'hit')
  assert.equal(cancel.a.throwBuffer, 0)
})

test('Lüfter und Tuch geben keinen zweiten Absprung in der Luft', () => {
  const { a, b, s, step } = setup()
  a.x = -4
  b.x = 4
  s.time = 7.99
  step()
  const speeds = [a.vy, b.vy]
  step(1, { jump: true }, { jump: true })
  assert.ok(a.vy > 10 && a.vy < speeds[0])
  assert.ok(b.vy > 9 && b.vy < speeds[1])
})

test('Ein geglückter Befreiungsdruck löst keinen gepufferten Sprung aus', () => {
  const { b, step } = setup()
  step(22, { grab: true })
  step(1, { grab: true }, { jump: true })
  step(12)
  assert.equal(b.held, -1)
  assert.equal(b.vy, 0)
})

test('F vor dem Loslassen im selben Serverschritt wirft, die umgekehrte Reihenfolge löst nur den Griff', () => {
  for (const grabbedAtPush of [true, false]) {
    const { b, step } = setup()
    step(40, { grab: true })
    step(1, { push: true, grab: false, grabbedAtPush })
    assert.equal(b.held, -1)
    assert.equal(b.action === 'hit', grabbedAtPush)
  }
})

test('Absprung aus dem Hang vor E-loslassen zieht auch im selben Serverschritt hoch', () => {
  for (const grabbedAtJump of [true, false]) {
    const { a, step } = setup()
    a.x = 9.94
    step(3, { x: 1, grab: true })
    assert.ok(a.hang > 0)
    step(1, { jump: true, grabbedAtJump })
    assert.equal(a.climb > 0, grabbedAtJump)
  }
})

test('Konter schützt vor Griff und Schubser unabhängig von Eintrittsreihenfolge', () => {
  for (const action of [{ grab: true }, { push: true }])
    for (const reverse of [false, true]) {
      const { a, b, s, step } = setup()
      if (reverse) s.players.reverse()
      step(1, action, { dodge: true })
      assert.equal(a.impact, 'counter')
      assert.ok(a.vx < 0 && b.dodgeCD > 0)
      assert.equal(b.held, -1)
    }
})
test('Ausweichen durchquert einen Gegner und hat Abklingzeit', () => {
  const { a, b, step } = setup()
  step(1, { dodge: true, x: 1 }, { push: true })
  step(12)
  assert.ok(a.x > b.x && a.x < 3.6)
  assert.equal(a.impulse, 0)
  step(1, { dodge: true })
  assert.equal(a.parry, 0)
})
test('Aufprall trifft mehrere Spieler auf dem Boden, aber keine Springer', () => {
  const { a, b, s, step } = setup()
  const c = Object.assign(player(2, 'Kai'), { x: -1, alive: true }),
    d = Object.assign(player(3, 'Kim'), { z: 1, alive: true, y: 1.9, vy: 2 })
  s.players.push(c, d)
  a.y = 1.3
  step(1, { push: true })
  step(6)
  assert.equal(a.action, 'slam')
  assert.ok(b.vx > 0 && c.vx < 0)
  assert.equal(d.impulse, 0)
  assert.ok(a.slamCD > 2)
})
test('Kraftwurf stößt eine dritte Person um', () => {
  const { a, b, s, step } = setup()
  const third = Object.assign(player(2, 'Kai'), { x: 3.2, alive: true })
  s.players.push(third)
  step(68, { grab: true })
  step(1, { grab: true, push: true })
  assert.equal(a.action, 'power')
  assert.equal(b.impact, 'power')
  assert.ok(b.vx > 11)
  step(8)
  assert.equal(third.impact, 'domino')
  assert.equal(third.hitBy, a.id)
})
test('Zweiter Schubser gegen dieselbe Figur verstärkt die Kombo', () => {
  const { a, b, step } = setup()
  step(1, { push: true })
  const speed = b.vx
  step(36, { x: 1 })
  assert.ok(b.x > a.x)
  step(1, { push: true })
  assert.equal(b.impact, 'combo')
  assert.ok(b.vx > speed)
})
test('Vier unterschiedliche, gemeinsame Dachpläne und Bodenbedingungen', () => {
  const orders = new Set()
  for (let r = 1; r <= 4; r++) {
    const grid = layout(r)
    orders.add(grid.map((p) => p.at).join(','))
    waves.forEach((t, i) => {
      assert.equal(grid.filter((p) => floor(p.x, p.z, t, r)).length, 21 - i * 4)
      assert.equal(grid.filter((p) => floor(p.x, p.z, t - 0.02, r)).length, 25 - i * 4)
    })
    assert.ok(floor(0, 0, duration, r))
  }
  assert.equal(orders.size, 4)
  assert.equal(mode(5), mode(1))
  assert.ok(mode(3).grip < mode(1).grip && mode(4).gravity < mode(1).gravity)
})
test('Auf Glatteis verlängert sich der Bremsweg bei gleichem Anlauf', () => {
  function stoppingDistance(round) {
    const { s, a, step } = setup()
    s.round = round
    Object.assign(a, { x: -5, z: -5 })
    step(45, { x: 1 })
    const start = a.x
    step(60)
    assert.ok(a.alive && Math.abs(a.vx) < 0.01)
    return a.x - start
  }
  const normal = stoppingDistance(1)
  const ice = stoppingDistance(3)
  assert.ok(ice > 3 * normal && ice < 1.5)
})
test('Mondflug verlängert den Sprung und lässt die Figur wieder sicher landen', () => {
  function jump(round) {
    const { s, a, step } = setup()
    s.round = round
    step(1, { jump: true })
    let peak = 0
    let frames = 0
    while (a.y > 0 && frames < 120) {
      peak = Math.max(peak, a.y)
      frames++
      step()
    }
    assert.equal(a.y, 0)
    assert.equal(a.vy, 0)
    return { peak, frames }
  }
  const normal = jump(1)
  const moon = jump(4)
  assert.ok(moon.frames > 1.4 * normal.frames && moon.peak > 1.4 * normal.peak)
})
test('Druckwelle trifft pro Durchgang nur einmal und lässt sich überspringen', () => {
  const { s, a, b, step } = setup()
  s.round = 2
  s.time = 6
  Object.assign(a, { x: -2 })
  Object.assign(b, { x: 2 })
  step(1, {}, { jump: true })
  step(27)
  assert.equal(a.impact, 'pulse')
  assert.equal(a.impulse, 1)
  assert.equal(b.impulse, 0)
})

test('Gleichzeitiges Schubsen prallt in beiden Sitzreihenfolgen ab', () => {
  for (const reverse of [false, true]) {
    const { s, a, b, step } = setup()
    if (reverse) s.players.reverse()
    step(1, { push: true }, { push: true })
    assert.equal(a.impact, 'clash')
    assert.equal(b.impact, 'clash')
    assert.ok(a.vx < 0 && a.vx === -b.vx)
  }
})
test('Ein Richtungswechsel beim Abwurf nimmt die gehaltene Figur mit', () => {
  const { a, b, step } = setup()
  step(40, { grab: true })
  step(1, { x: -1, push: true, grab: true })
  assert.ok(b.x < a.x && b.vx < 0)
})

test('Umschalt wertet die Richtung beim Drücken aus, auch bei sofortigem Loslassen oder Anlaufen', () => {
  for (const x of [0, -1]) {
    const { a, step } = setup()
    const press = queueInput(empty(), { ...empty(), x, dodge: true })
    const latest = queueInput(press, { ...empty(), x: x ? 0 : 1 })
    step(1, latest)
    assert.equal(a.action, x ? 'dash' : 'brace')
    assert.equal(a.vx, x ? -13.5 : 0)
  }
})

test('Beim schnellen Richtungswechsel zählt für den Schubser F, für den Lauf die letzte Eingabe', () => {
  const { a, b, step } = setup()
  a.dx = -1
  const press = queueInput(empty(), { ...empty(), x: 1, push: true })
  step(1, queueInput(press, { ...empty(), x: -1 }))
  assert.equal(b.impact, 'push')
  assert.ok(b.vx > 0 && a.vx < 0)
})

function testRig() {
  function joint(parent, x, y, z = 0) {
    const part = new Group()
    parent.add(part)
    part.position.set(x, y, z)
    return part
  }
  const root = new Group(),
    hips = joint(root, 0, 0.98),
    body = joint(hips, 0, 0.04),
    head = joint(body, 0, 0.79, 0.025)
  root.scale.setScalar(1.24)
  const limbs = [-1, 1].map((side) => {
    const leg = joint(hips, side * 0.153, 0),
      shin = joint(leg, 0, -0.475),
      shoe = joint(shin, 0, -0.382, 0.023)
    const arm = joint(body, side * 0.32, 0.535),
      elbow = joint(arm, 0, -0.337)
    return { side, leg, shin, shoe, arm, elbow }
  })
  return { root, hips, body, head, limbs }
}

test('Die Standsohle bleibt bei Gewichtsverlagerung und wechselndem Tempo am selben Ort', () => {
  const rig = testRig()
  const { root, hips, limbs } = rig
  const plant = legSolver(rig)
  for (const l of limbs) {
    const length = 0.92
    for (const phase of [0, 0.07, 0.18, 0.33, 0.58, 0.68]) {
      root.position.z = length * phase * root.scale.z
      hips.position.set(0.04 * Math.sin(phase * 9), 0.79, 0)
      hips.rotation.set(0.1, 0, l.side * (phase - 0.34) * 0.3)
      plant(l, l.side * 0.06, stepForward(phase, length), stepLift(phase), 0, 1)
      for (const z of [-0.15, 0.27]) {
        const sole = l.shoe.localToWorld(new Vector3(0, -0.099, z))
        const target = new Vector3(l.side * 0.213, 0.005, length * 0.34 + z).multiplyScalar(root.scale.z)
        assert.ok(sole.distanceTo(target) < 1e-6)
      }
    }
  }
  assert.ok(stepLift(1.25) > 0.2)
  assert.equal(stepForward(0, 0.92).toFixed(6), stepForward(2, 0.92).toFixed(6))
})

test('Gelenke halten beim Sturz ihre Länge, landen auf Beton und blenden wieder aus', () => {
  const rig = testRig()
  const { root, hips } = rig
  const doll = ragdoll(rig)
  const { a, b, step, s } = setup()
  a.x = -3
  b.x = -2
  step(65, { grab: true })
  step(1, { grab: true, push: true })
  let tipped = false,
    ground = false
  for (let frame = 0; frame < 68; frame++) {
    doll.restore()
    assert.equal(hips.position.y, 0.98)
    assert.equal(hips.quaternion.w, 1)
    root.position.set(b.x, b.y, b.z)
    doll.solve(b, s.round, s.time, 1 / 60, false)
    if (frame < 30) assert.ok(doll.active)
    if (doll.active) {
      const n = doll.nodes
      assert.ok(n.every((v) => Number.isFinite(v.length()) && v.y >= 0.1))
      assert.ok(Math.abs(n[3].distanceTo(n[5]) - 0.475 * 1.24) < 0.045)
      assert.ok(Math.abs(n[9].distanceTo(n[11]) - 0.337 * 1.24) < 0.045)
      if (Math.abs(n[2].y - n[0].y) < 0.48) tipped = true
      if (frame > 25 && n.some((v) => v.y < 0.2)) ground = true
    }
    step()
  }
  assert.ok(tipped && ground)
  assert.equal(doll.active, false)
})

function onMap(id, count = 2) {
  const s = room('MAP', 0)
  s.players = Array.from({ length: count }, (_, i) => player(i, 'Spieler ' + i))
  initializeRound(s, id)
  s.phase = 'play'
  return s
}

test('Kranwerft und Parkdeck bleiben erhalten, aber auch alte Trainingsanfragen starten nur aktive Maps', () => {
  assert.deepEqual(mapIds, ['baustellendach', 'frachtkai', 'radar'])
  for (const id of ['werft', 'parkdeck']) {
    assert.ok(allMapIds.includes(id))
    const s = Object.assign(room('TRAIN', 0, true), { selected: id })
    for (const draw of [0, 0.25, 0.45, 0.99]) {
      resetRound(s, () => draw)
      assert.equal(s.mapId, mapIds[Math.floor(draw * mapIds.length)])
    }
  }
})

test('Jede aktive Map hat dieselbe Losgröße und jede Runde zieht genau einmal, auch bei einer Wiederholung', (t) => {
  const s = room('DRAW', 0)
  s.players = [player(0, 'A'), player(1, 'B')]
  const counts = new Map(mapIds.map((id) => [id, 0]))
  const samples = 100 * mapIds.length
  for (let i = 0; i < samples; i++) {
    resetRound(s, () => (i + 0.5) / samples)
    counts.set(s.mapId, counts.get(s.mapId) + 1)
  }
  assert.deepEqual(
    [...counts.values()],
    mapIds.map(() => 100),
  )

  const draws = [0.4, 0.4, 0.87]
  const rng = t.mock.method(Math, 'random', () => draws.shift())
  resetRound(s)
  assert.equal(s.mapId, mapIds[1])
  s.wait = 0
  tick(s, new Map())
  assert.equal(s.phase, 'play')
  assert.equal(rng.mock.callCount(), 1)
  s.phase = 'score'
  s.wait = 0
  tick(s, new Map())
  assert.equal(s.phase, 'count')
  assert.equal(s.mapId, mapIds[1])
  resetRound(s)
  assert.equal(s.mapId, mapIds.at(-1))
  assert.equal(rng.mock.callCount(), 3)
})

test('Alle Maps starten mit vier freien, spiegelgleichen Plätzen auf demselben Stockwerk', () => {
  for (const id of allMapIds) {
    const s = onMap(id, 4)
    assert.equal(s.mapId, id)
    assert.equal(
      s.players.every((p) => p.y === 0 && isGrounded(id, s.round, p, 0)),
      true,
    )
    const cover = coversFor(id)
    assert.equal(
      s.players.some((p) => hitsCover(cover, p.x, p.z, p.y)),
      false,
    )
    const [a, b, c, d] = spawnsFor(id)
    assert.deepEqual([a[0], a[1]], [-c[0], -c[1]])
    assert.deepEqual([b[0], b[1]], [-d[0], -d[1]])
    for (const p of s.players) {
      const distances = cover.map((c) => Math.hypot(p.x - c.x, p.z - c.z)).sort((a, b) => a - b)
      assert.deepEqual(
        distances,
        cover.map((c) => Math.hypot(a[0] - c.x, a[1] - c.z)).sort((a, b) => a - b),
      )
    }
  }
})

function walk(s, x, z) {
  const p = s.players[0]
  for (let i = 0; i < 180; i++) {
    assert.ok(p.alive && p.y >= -0.02, s.mapId + ' verlor den Boden')
    const dx = x - p.x
    const dz = z - p.z
    const d = Math.hypot(dx, dz)
    if (d < 0.04) return
    const speed = Math.min(1, d * 2.4)
    tick(s, new Map([[p.id, { ...empty(), x: (speed * dx) / d, z: (speed * dz) / d }]]))
  }
  assert.fail(s.mapId + ' erreicht ' + [x, z] + ' nicht')
}

test('Beide Rampen jeder mehrstöckigen Map sind in beide Richtungen begehbar', () => {
  for (const side of [-1, 1]) {
    const werft = onMap('werft')
    const p = werft.players[0]
    Object.assign(p, { x: -5.5, z: side * 6.7 })
    Object.assign(werft.players[1], { x: 8, z: 0 })
    walk(werft, 0, side * 6.7)
    walk(werft, 0, 0)
    assert.equal(p.y, 4)
    walk(werft, 0, -side * 6.7)
    assert.equal(p.y, 0)

    const parkdeck = onMap('parkdeck')
    const q = parkdeck.players[0]
    Object.assign(q, { x: side * 6.6, z: 4.8 })
    Object.assign(parkdeck.players[1], { x: 0, z: -4 })
    walk(parkdeck, side * 9, 4.8)
    walk(parkdeck, side * 9, 0)
    walk(parkdeck, side * 2.45, 0)
    assert.equal(q.y, 3.6)
    walk(parkdeck, side * 2.45, 2.9)
    walk(parkdeck, -side * 2.45, 2.9)
    walk(parkdeck, -side * 2.45, 0)
    walk(parkdeck, -side * 9, 0)
    assert.equal(q.y, 0)
  }
})

test('Bots erreichen das Parkdeck über die Auffahrten, ohne gegen die Rampenseite zu laufen', () => {
  const s = onMap('parkdeck', 4)
  for (const p of s.players) p.bot = true
  const reachedUpper = new Set()
  for (let i = 0; i < 420; i++) {
    tick(s, new Map())
    for (const p of s.players)
      if (p.y === 3.6 && isGrounded(s.mapId, s.round, p, s.time)) reachedUpper.add(p.id)
  }
  assert.ok(reachedUpper.has(1) && reachedUpper.has(3))
})

test('Deckung ist massiv und der Aufprall auf dem Oberdeck trifft keine Spieler darunter', () => {
  const s = onMap('frachtkai')
  const a = s.players[0]
  const c = newMaps.frachtkai.covers[0]
  Object.assign(a, { x: c.x - 2.5, z: c.z })
  for (let i = 0; i < 30; i++) tick(s, new Map([[a.id, { ...empty(), x: 1 }]]))
  assert.ok(a.x > c.x - 2 && a.x < c.x - c.w / 2 - coverRadius)
  assert.equal(a.vx, 0)

  const w = onMap('werft', 3)
  const [p, above, below] = w.players
  Object.assign(p, { x: 0, y: 4.9, z: 0 })
  Object.assign(above, { x: 1.4, y: 4, z: 0 })
  Object.assign(below, { x: 1.4, y: 0, z: 0 })
  tick(w, new Map([[p.id, { ...empty(), push: true }]]))
  for (let i = 0; i < 6; i++) tick(w, new Map())
  assert.equal(p.action, 'slam')
  assert.equal(above.impact, 'slam')
  assert.equal(below.impact, '')
  assert.equal(below.y, 0)
})

test('Frachtbrücken stürzen nacheinander ein und Schaltschränke schirmen die Radarwelle ab', () => {
  const f = onMap('frachtkai', 3)
  const [north, south, middle] = f.players
  Object.assign(north, { x: 0, z: -8 })
  Object.assign(south, { x: 0, z: 8 })
  Object.assign(middle, { x: 0, z: 0 })
  f.time = 13 - 1 / 60
  assert.ok(f.players.every((p) => isGrounded(f.mapId, f.round, p, f.time)))
  tick(f, new Map())
  assert.ok(north.vy < 0 && south.vy === 0)
  assert.equal(middle.y, 0)
  f.time = 26 - 1 / 60
  assert.ok(isGrounded(f.mapId, f.round, south, f.time))
  tick(f, new Map())
  assert.ok(south.vy < 0)
  assert.equal(middle.y, 0)

  const s = onMap('radar')
  const [sheltered, exposed] = s.players
  Object.assign(exposed, { x: 0, z: -5 })
  s.time = 6.5
  for (let i = 0; i < 40; i++) tick(s, new Map())
  assert.equal(sheltered.lastWave, 6)
  assert.equal(sheltered.impact, '')
  assert.equal(exposed.impact, 'pulse')
})

import { encode, decode } from '../src/game/wire.ts'
import { timing } from '../src/game/arena.ts'
import { createSeededRandom } from '../src/utils/random.ts'

test('Kompakter Zustand erhält alle vier Plätze, Eingriffe und Werte', () => {
  const s = onMap('radar', 4)
  s.players[2].held = 1
  s.players[1].holding = 2
  const data = encode(s)
  assert.ok(data.length < JSON.stringify(s).length * 0.6)
  assert.deepEqual(
    decode(JSON.parse(data).state),
    JSON.parse(JSON.stringify(s, (_, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v))),
  )
})
test('Einsturz beendet Kantenrettung und alle Verbindungen genau beim Bruch', () => {
  const { s, a, b, step } = setup()
  Object.assign(a, { x: 8.95, z: 8 })
  Object.assign(b, { x: 9.99, z: 8 })
  s.time = 11.8
  step(3, {}, { x: 1, grab: true })
  step(1, { grab: true }, { grab: true })
  assert.equal(a.holding, 1)
  step(9, { grab: true }, { grab: true })
  assert.equal(a.holding, -1)
  assert.equal(b.held, -1)
  assert.equal(b.hang, 0)
})
test('Unterquerung in der Werft, Sprung unter der Decke und Fall durchs Atrium', () => {
  const w = onMap('werft')
  Object.assign(w.players[0], { x: -8, z: 0 })
  walk(w, 8, 0)
  Object.assign(w.players[0], { x: 0, z: 0, vx: 0 })
  for (let i = 0; i < 60; i++) {
    tick(w, new Map([[0, { ...empty(), jump: i === 0 }]]))
    assert.ok(w.players[0].y + 1.65 < 3.69)
  }
  const s = onMap('parkdeck')
  const a = s.players[0]
  Object.assign(a, { x: 0, z: 0, y: 4.7, vy: -2 })
  for (let i = 0; i < 60; i++) tick(s, new Map())
  assert.equal(a.y, 0)
  assert.ok(a.alive)
})
test('Eine schnelle Figur durchquert keine dünne Deckung', () => {
  const s = onMap('parkdeck'),
    p = s.players[0],
    c = newMaps.parkdeck.covers[0]
  Object.assign(p, { x: c.x, z: c.z - 2.6, vz: 360, stun: 1 })
  tick(s, new Map())
  assert.ok(p.z < c.z - c.d / 2)
  assert.equal(p.vz, 0)
})
test('Rettung am Oberdeck, auch wenn neben der Kante eine untere Etage liegt', () => {
  const s = onMap('werft'),
    [p, q] = s.players
  Object.assign(p, { x: 5.72, z: 0, y: 4, dx: 1, dz: 0 })
  Object.assign(q, { x: 6.59, z: 0, y: 4 })
  const run = (n, u, v) => {
    for (let i = 0; i < n; i++)
      tick(
        s,
        new Map([
          [0, { ...empty(), ...u }],
          [1, { ...empty(), ...v }],
        ]),
      )
  }
  run(2, {}, { x: 1, grab: true })
  assert.ok(q.hang > 0)
  run(1, { grab: true }, { grab: true })
  assert.equal(p.holding, q.id)
  run(Math.ceil(timing.pull * 60) + 2, { x: -1, grab: true }, { grab: true })
  run(32, {}, {})
  assert.equal(q.grabs, 1)
  assert.equal(q.y, 4)
})
test('Ein Wurf quer über die Rampe behält die Richtung und fällt auf das untere Deck', () => {
  const s = onMap('werft'),
    [p, q] = s.players
  Object.assign(p, { x: 0, z: 4, y: 2, dx: 1, dz: 0 })
  Object.assign(q, { x: 1, z: 4, y: 2 })
  for (let i = 0; i < 41; i++) tick(s, new Map([[0, { ...empty(), grab: true, push: i === 40 }]]))
  assert.equal(q.impact, 'throw')
  assert.ok(q.vx > 0)
  for (let i = 0; i < 90; i++) tick(s, new Map())
  assert.equal(q.y, 0)
  assert.ok(q.alive && q.x > 2)
})
test('Kartenwahl gilt nur im Training und jede Bot-Stärke spielt auf jeder Karte aktiv', () => {
  const rand = createSeededRandom(17)
  for (const selected of mapIds)
    for (const level of ['easy', 'normal', 'hard']) {
      const s = Object.assign(room('TRAIN', 0, true), { selected, level })
      s.players = [0, 1, 2, 3].map((i) => player(i, 'Bot' + i, true))
      resetRound(s, rand)
      assert.equal(s.mapId, selected)
      s.phase = 'play'
      for (let i = 0; i < 3601 && s.phase === 'play'; i++) tick(s, new Map())
      assert.equal(s.phase, 'score')
      assert.ok(
        s.players.some((p) => p.impulse || !p.alive),
        selected + ' ' + level,
      )
      const scores = s.players.reduce((n, p) => p.score + n, 0)
      assert.equal(scores, s.winner < 0 ? 0 : 1)
      tick(s, new Map())
      assert.equal(
        s.players.reduce((n, p) => p.score + n, 0),
        scores,
      )
    }
})
test('Befreiung ist einmalig, zu spät bleibt zu spät, Griff verfällt', () => {
  for (const when of [5, 36]) {
    const { a, b, step } = setup()
    step(when, { grab: true })
    step(1, { grab: true }, { jump: true })
    assert.equal(b.held, a.id)
    step(16, { grab: true })
    step(1, { grab: true }, { jump: true })
    assert.equal(b.held, a.id)
    step(Math.ceil(timing.hold * 60), { grab: true })
    assert.equal(a.holding, -1)
    assert.equal(b.held, -1)
  }
})
import {
  collapseWarning,
  collapseTimes,
  warningAt,
  pulseAt,
  groundHeight,
  surfacesFor,
} from '../src/game/rounds.ts'
test('Zwei volle Sekunden Vorwarnung und gemeinsamer Kollisionszeitpunkt auf jeder Karte', () => {
  for (const id of allMapIds)
    for (const at of collapseTimes(id)) {
      const plate = surfacesFor(id, 1).find((p) => p.at === at)
      assert.ok(plate)
      const supported = (t) => groundHeight(id, 1, plate.x, plate.z, t, 0)
      assert.equal(warningAt(at, at - 2 - 1 / 60), false)
      for (let i = 120; i > 0; i--) {
        const t = at - i / 60
        assert.ok(warningAt(at, t))
        assert.match(collapseWarning(id, t), /Einsturz/)
        assert.equal(supported(t), 0)
        if (id === 'radar') assert.equal(pulseAt(1, t, id), undefined)
      }
      assert.equal(supported(at), undefined)
      assert.equal(warningAt(at, at), false)
      assert.equal(collapseWarning(id, at), '')
    }
  assert.equal(pulseAt(1, 6, 'radar').age, 0)
})
test('Echter Sprung vom oberen Ring durch das Atrium nach dem ersten Bruch', () => {
  const s = onMap('parkdeck')
  s.time = 12
  const p = s.players[0]
  Object.assign(p, { x: 0, z: -2.3, y: 3.6 })
  let peak = 0
  for (let i = 0; i < 90; i++) {
    tick(s, new Map([[0, { ...empty(), jump: i === 0, z: i < 18 ? 0.88 : i < 32 ? -0.35 : 0 }]]))
    peak = Math.max(peak, p.y)
  }
  assert.ok(peak > 4.8)
  assert.ok(p.alive && Math.abs(p.z) < 2, 'z=' + p.z)
  assert.equal(p.y, 0)
})
test('Kantenfang nach einem Schubser und vollständige Selbstrettung', () => {
  const { a, b, step } = setup()
  a.x = 7.4
  b.x = 8.4
  step(1, { push: true })
  assert.equal(b.impact, 'push')
  for (let i = 0; i < 40 && !b.hang; i++) step(1, {}, { grab: true })
  assert.ok(b.hang > 0)
  step(1, {}, { grab: true, jump: true })
  assert.ok(b.climb > 0)
  step(30)
  assert.ok(b.alive && b.grabs === 1 && b.y === 0 && b.x < 10)
})
test('Durchgehende Auffahrten nach dem Hofbruch und bleibende Mittelbrücke', () => {
  for (const side of [-1, 1]) {
    const w = onMap('werft')
    w.time = 34
    Object.assign(w.players[0], { x: 0, z: side * 6.7 })
    walk(w, 0, 0)
    assert.equal(w.players[0].y, 4)
    const k = onMap('frachtkai')
    k.time = 27
    Object.assign(k.players[0], { x: side * 4, z: 0 })
    walk(k, -side * 4, 0)
  }
})
test('Ein Sprung direkt vor dem Stampfen löst nach dem Aufprall keinen zweiten Sprung aus', () => {
  for (const gap of [0, 1]) {
    const { a, step } = setup()
    step(1, { jump: true })
    step(4)
    if (gap) step(1, { jump: true })
    step(1, { jump: !gap, push: true })
    assert.ok(a.slam)
    step(9)
    assert.equal(a.action, 'slam')
    assert.equal(a.y, 0)
    assert.equal(a.jumpBuffer, 0)
  }
})

test('Private Wertung bleibt nach einem Sieg auch über zwei ausgefallene Starts bei 1:0', () => {
  const { s, a, b, step } = setup()
  b.y = -7
  step()
  assert.equal(s.phase, 'score')
  assert.equal(a.score, 1)
  b.online = false
  step(870)
  assert.equal(a.score, 1)
  assert.equal(s.round, 1)
  assert.equal(s.phase, 'score')
  b.online = true
  step(420)
  assert.equal(s.round, 2)
  assert.equal(s.phase, 'play')
  assert.ok(a.alive && b.alive)
  a.y = -7
  step(10)
  assert.equal(b.score, 1)
})

test('Das Ergebnis bleibt unabhängig von der Wiederbelegung eines Outfits', () => {
  const s = onMap('radar', 3)
  s.players[0].score = 2
  s.players[1].y = s.players[2].y = -7
  tick(s, new Map())
  s.players.splice(0, 1, player(0, 'Ersatz'))
  const { result } = decode(JSON.parse(encode(s)).state)
  assert.equal(result.players[0].name, 'Spieler 0')
  assert.equal(result.players[0].score, 3)
  assert.equal(result.winner, 0)
})
for (const reverse of [false, true]) {
  const grip = (n, action = {}, escape = {}) => {
    const f = setup()
    if (reverse) f.s.players.reverse()
    f.step(n, { grab: true })
    f.step(1, { grab: true, ...action }, escape)
    return f
  }
  for (const n of [14, 15, 33, 34])
    test('Befreien Schritt ' + n + ' umgekehrt=' + reverse, () => {
      const { b, step } = grip(n, {}, { jump: true })
      const success = n === 15 || n === 33
      assert.equal(b.held, success ? -1 : 0)
      assert.equal(b.tried, true)
      step(12, { grab: true })
      if (success) assert.equal(b.y, 0)
    })
  for (const [n, action] of [
    [35, 'grab'],
    [36, 'throw'],
    [62, 'throw'],
    [63, 'power'],
    [89, 'grab'],
    [90, 'grab'],
  ])
    test('Wurf Schritt ' + n + ' umgekehrt=' + reverse, () => {
      const { a, b, step } = grip(n, { push: n !== 89 })
      assert.equal(a.action, action)
      assert.equal(b.held, n === 35 || n === 89 ? 0 : -1)
      if (n === 35) {
        step(1, { grab: true })
        assert.equal(a.action, 'throw')
      }
    })
}

test('Countdown wartet ohne Auslosung, Zuschauer zählen erst ab nächster Runde', () => {
  const { s, a, b, step } = setup()
  s.phase = 'count'
  s.wait = 0.01
  b.online = false
  s.players.push(player(2, 'Gast'))
  step(200)
  assert.equal(s.phase, 'count')
  assert.equal(s.time, 3)
  assert.equal(s.round, 1)
  b.online = true
  step()
  assert.equal(s.phase, 'play')
  b.y = -7
  step(5)
  assert.equal(a.score, 1)
  assert.equal(s.result.players.length, 2)
})
test('Echtes Unentschieden bleibt nach späterem Beitritt erhalten', () => {
  const { s, a, b, step } = setup()
  a.y = b.y = -6
  step()
  s.players.push(player(2, 'Gast'))
  const r = decode(JSON.parse(encode(s)).state).result
  assert.equal(r.winner, -1)
  assert.deepEqual(
    r.players.map((p) => p.score),
    [0, 0],
  )
  assert.ok(Object.isFrozen(s.result.players[0]))
})
test('Druckwelle unterbricht einen Griff beidseitig', () => {
  const { s, a, b, step } = setup()
  s.mapId = 'radar'
  s.time = 5.97
  step(1, { grab: true })
  assert.equal(a.holding, 1)
  step(2, { grab: true })
  assert.equal(a.impact, 'pulse')
  assert.equal(a.holding, -1)
  assert.equal(b.held, -1)
  assert.equal(b.gripStep, 0)
})
test('Übergang vom Griff zur Kantenrettung und Kontakt vor erfolgreicher Hilfe', () => {
  const { s, a, b, step } = setup()
  Object.assign(a, { x: 9.55 })
  Object.assign(b, { x: 9.96 })
  step(1, { grab: true })
  assert.equal(b.held, 0)
  step(16, {}, { grab: true })
  assert.ok(b.hang > 0)
  assert.equal(b.held, -1)
  step(1, { grab: true }, { grab: true })
  step(44, { grab: true, x: -1 }, { grab: true })
  assert.ok(b.climb > 0)
  assert.deepEqual(
    s.events.map((e) => e.kind),
    ['catch'],
  )
  step(30)
  assert.deepEqual(
    s.events.map((e) => e.kind),
    ['catch', 'assist'],
  )
})
test('Einbrechender Halt unterbricht die Stützpose ohne Rettungssignal', () => {
  const { s, b, step } = setup()
  Object.assign(b, { edgeX: 9.98, edgeY: 0, edgeZ: 8, climb: 0.35, assisted: true, climbX: 9.5, climbZ: 8 })
  s.time = 11.99
  step()
  assert.equal(b.climb, 0)
  assert.ok(b.vy < 0)
  assert.equal(s.events.length, 0)
})
for (const at of [6, 48])
  test('Radar gleiche Distanz, offene Flanke, Sprung und Parade bei ' + at + ' s', () => {
    const s = onMap('radar', 4)
    const [safe, hit, jump, parry] = s.players
    const r = 5.9
    Object.assign(safe, { x: r / Math.sqrt(2), z: r / Math.sqrt(2) })
    Object.assign(hit, { x: Math.sqrt(r * r - 2.85 ** 2), z: 2.85 })
    Object.assign(jump, { x: 0, z: -r, y: 1, vy: 1 })
    Object.assign(parry, { x: -r, z: 0 })
    s.time = at + 0.91
    tick(s, new Map([[3, { ...empty(), dodge: true }]]))
    assert.equal(hit.impact, 'pulse')
    for (const p of [safe, jump, parry]) {
      assert.equal(p.impact, '')
      assert.equal(p.lastWave, at)
    }
    assert.equal(s.events.length, 1)
    assert.equal(s.events[0].kind, 'cover')
    assert.ok(Math.abs(s.events[0].x - 2.025) < 1e-6)
  })
for (const points of [0, 2])
  test('Wasserkontakt genau einmal bis zur Wertung mit ' + points + ' Punkten', () => {
    const s = onMap('frachtkai')
    const [a, b] = s.players
    a.score = points
    Object.assign(b, { x: 0, y: -5.85, z: 2, vx: 3, vy: -5 })
    tick(s, new Map())
    assert.equal(s.events.length, 0)
    const prev = b.x
    tick(s, new Map())
    assert.equal(s.phase, points === 2 ? 'end' : 'score')
    assert.equal(s.events[0].kind, 'splash')
    assert.ok(s.events[0].x > prev && s.events[0].x < b.x)
    tick(s, new Map())
    assert.equal(s.events.length, 1)
    assert.equal(decode(JSON.parse(encode(s)).state).events[0].id, b.id)
  })

test('Leitung erhält alle Griffschritte und bei Schritt 90 löst sich der Griff auch ohne Wurf', () => {
  const { s, a, b, step } = setup()
  for (let n = 0; n <= 90; n++) {
    step(1, { grab: true })
    const packet = decode(JSON.parse(encode(s)).state)
    for (const p of packet.players) assert.equal(p.gripStep, n === 90 ? 0 : n)
    if (n < 90) assert.equal(b.held, 0)
  }
  assert.equal(a.holding, -1)
  assert.equal(b.held, -1)
})

test('Reservierung in einem Raum hält nur dessen Uhr an und verbraucht kein Los', () => {
  const first = setup()
  const second = setup()
  first.b.online = false
  const start = first.s.time
  resetRound(first.s, () => assert.fail('kein Los ohne Gegner'))
  first.step(240)
  second.step(240)
  assert.equal(first.s.time, start)
  assert.equal(first.s.round, 1)
  assert.equal(second.s.time, start + 4)
  assert.equal(second.s.phase, 'play')
})

test('Befreiung auf der letzten erlaubten Stufe bleibt einmalig und startet keinen Sprung', () => {
  const { a, b, step } = setup()
  step(14, { grab: true })
  step(1, { grab: true }, { jump: true })
  step(18, { grab: true })
  step(1, { grab: true }, { jump: true })
  assert.equal(b.held, a.id)
  assert.equal(a.gripStep, 33)
  assert.equal(b.tried, true)
  assert.equal(b.jumpBuffer, 0)
})
