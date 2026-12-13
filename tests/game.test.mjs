import { Group } from 'three'
import { ragdoll } from '../src/entities/ragdoll.ts'
import { layout, mode, waves, duration } from '../src/game/rounds.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tick, room, player, resetRound, empty, tiles, floor } from '../src/game/arena.ts'
function setup() {
  const s = room('SAMPLE', 0)
  const a = player(0, 'Mika'),
    b = player(1, 'Lou')
  s.players = [a, b]
  resetRound(s)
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

test('Gelenke halten beim Sturz ihre Länge, landen auf Beton und blenden wieder aus', () => {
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
    return { leg, shin, shoe, arm, elbow }
  })
  const doll = ragdoll({ root, hips, body, head, limbs })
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
