import { room, player, tick, resetRound } from '../src/game/arena.ts'
import { mapIds } from '../src/game/maps.ts'
import { createSeededRandom } from '../src/utils/random.ts'
const rand = createSeededRandom(73)
for (const selected of mapIds) {
  const counts = []
  for (const level of ['easy', 'normal', 'hard']) {
    let draws = 0,
      hits = 0,
      total = 0
    for (let r = 0; r < 8; r++) {
      const s = Object.assign(room('TEST', 0, true), { level, round: r, selected })
      s.players = [0, 1, 2, 3].map((i) => player(i, 'Bot' + i, true))
      resetRound(s, rand)
      s.phase = 'play'
      for (let i = 0; i < 3601 && s.phase === 'play'; i++) tick(s, new Map())
      total += s.time
      hits += s.players.reduce((n, p) => n + p.impulse, 0)
      if (s.winner === -1) draws++
    }
    counts.push({ level, draws, hits, seconds: Math.round(total / 8) })
  }
  console.log(selected, counts)
}
