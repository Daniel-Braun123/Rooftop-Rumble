import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = 'artifacts/spieltest-2/'
const read = (name) => JSON.parse(readFileSync(dir + name + '.json', 'utf8'))
const summary = {}
const fixed = (x) => Number(x.toFixed(2))
function stats(a) {
  a.sort((a, b) => a - b)
  const n = a.length
  assert.ok(a.every(Number.isFinite))
  return {
    n,
    median: fixed((a[Math.floor(n / 2)] + a[Math.floor((n - 1) / 2)]) / 2),
    p95: fixed(a[Math.ceil(0.95 * n) - 1]),
  }
}
for (const mode of ['vorher', 'nachher']) {
  const rows = read(mode + '-zeiten'),
    perf = read(mode + '/leistung')
  const rounds = {},
    reaction = {},
    render = {}
  for (const [id, samples] of Object.entries(perf.maps)) {
    const frame = samples.map((a) => a[0])
    const avg = (i) => samples.reduce((n, a) => n + a[i], 0) / samples.length
    render[id] = {
      ...stats(frame),
      fps: fixed(1000 / avg(0)),
      calls: fixed(avg(1)),
      triangles: Math.round(avg(2)),
    }
    for (const n of [2, 4]) {
      const runs = rows.filter((r) => r.selected === id && r.n === n)
      const values = (k) => stats(runs.filter((r) => r[k] !== null).map((r) => r[k]))
      const timeline = runs[0].events.map(({ at }, i) => {
        const stage = (k) => {
          const counts = runs.map((r) => r.events[i][k])
          return {
            twoPlus: counts.filter((v) => v >= 2).length,
            active: [0, 1, 2, 3, 4, null].map((j) => counts.filter((v) => v === j).length),
          }
        }
        return { at, warning: stage('warn'), fall: stage('fall') }
      })
      rounds[id + n] = {
        contact: values('contact'),
        firstOut: values('elimination'),
        end: values('end'),
        timeline,
        draws: runs.filter((r) => r.winner === -1).length,
      }
    }
  }
  for (const delay of [0, 100]) {
    const trace = read(mode + '/treffer-' + delay)
    for (const kind of ['turn', 'jump', 'push']) {
      const points = trace.filter((e) => e.kind === kind)
      assert.equal(points.length, kind === 'turn' ? 20 : 10)
      reaction[kind + delay] = Object.fromEntries(
        ['ring', 'body', 'confirm', 'motion'].map((k) => [k, stats(points.map((e) => e[k] - e.input))]),
      )
    }
  }
  summary[mode] = { rounds, reaction, render }
}
const old = read('vorher/kamera'),
  now = read('nachher/kamera')
summary.camera = Object.fromEntries(
  Object.keys(old).map((key) => [
    key,
    {
      before: fixed(old[key].height),
      after: fixed(now[key].height),
      percent: fixed((now[key].height / old[key].height - 1) * 100),
    },
  ]),
)
const duel = read('duell')
summary.duel = {
  frames: duel.length,
  alwaysVisible: duel.every((row) => row.within.length === 2 && row.within.every(Boolean)),
  maxFocus: Math.max(...duel.map((row) => row.focus)),
  grip: duel.find((r) => r.players[0].holding >= 0).time,
  throw: duel.find((r) => r.players[0].action === 'power').time,
  ledge: duel.find((r) => r.players[1].hang > 0).time,
  assist: duel.find((r) => r.players[1].hang && r.players[0].holding >= 0).time,
  saved: duel.find((r) => r.players[1].grabs > 0).time,
}
writeFileSync(dir + 'messwerte.json', JSON.stringify(summary, null, 2))
console.log(summary.camera, summary.duel)
for (const mode of ['vorher', 'nachher']) {
  console.log(mode, summary[mode].render)
  for (const [k, v] of Object.entries(summary[mode].reaction))
    console.log(k, ...Object.values(v).map((x) => x.median + '/' + x.p95))
  for (const [k, v] of Object.entries(summary[mode].rounds))
    console.log(k, ...[v.contact, v.firstOut, v.end].map((x) => x.median + '(' + x.n + ')'), v.draws)
}
