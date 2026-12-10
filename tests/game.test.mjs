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
