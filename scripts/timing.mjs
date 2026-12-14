import { writeFileSync } from 'node:fs'
import { room, player, tick, resetRound } from '../src/game/arena.ts'
import { mapIds } from '../src/game/maps.ts'
import { collapseTimes } from '../src/game/rounds.ts'
const rows = []
for (const selected of mapIds)
  for (const n of [2, 4]) {
    const times = collapseTimes(selected)
    const runs = []
    for (const level of ['easy', 'normal', 'hard'])
      for (let round = 0; round < 8; round++) {
        const s = Object.assign(room('TEST', 0, true), { level, round, selected })
        s.players = Array.from({ length: n }, (_, i) => player(i, 'Bot' + i, true))
        resetRound(s)
        s.phase = 'play'
        const r = {
          selected,
          n,
          level,
          round: s.round,
          contact: null,
          elimination: null,
          events: times.map((at) => ({ at, warn: null, fall: null })),
        }
        const controls = new Map()
        while (s.phase === 'play') {
          tick(s, controls)
          const alive = s.players.filter((p) => p.alive).length
          if (s.players.some((p) => p.held >= 0 || (p.impulse && p.hitBy >= 0))) r.contact ??= s.time
          if (alive < n) r.elimination ??= s.time
          for (const e of r.events) {
            if (s.time === e.at - 2) e.warn = alive
            if (s.time === e.at) e.fall = alive
          }
        }
        runs.push({ ...r, end: s.time, winner: s.winner })
      }
    rows.push(...runs)
    const median = (k) => {
      const values = runs
        .map((r) => r[k])
        .filter((x) => x != null)
        .sort((a, b) => a - b)
      return (
        (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) /
        2
      ).toFixed(2)
    }
    console.log(
      selected,
      n,
      ...['contact', 'elimination', 'end'].map(median),
      'draws',
      runs.filter((r) => r.winner < 0).length,
      '>=2',
      ...['warn', 'fall'].map((k) => runs.filter((r) => r.events[0][k] >= 2).length),
      'at 10/12/15/17/20',
      ...[10, 12, 15, 17, 20].map((t) => runs.filter((r) => r.end > t).length),
    )
  }
writeFileSync(
  'artifacts/spieltest-2/' + (process.argv[2] || 'zeiten') + '.json',
  JSON.stringify(rows, null, 2),
)
