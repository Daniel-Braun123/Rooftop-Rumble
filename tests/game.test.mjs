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
    [15, 21],
    [25, 17],
    [35, 13],
    [45, 9],
    [75, 5],
    [85, 1],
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
  other.s.time = 89.99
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
