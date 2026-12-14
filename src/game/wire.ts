import { dt, player, type Player, type State } from './arena.ts'
// Same schema in both bundles. Round snapshots only at the transport boundary.
const keys = Object.keys(player(0, '')).filter((k) => k !== 'grip') as (keyof Player)[]
// The result contains only names, outfits, scores and the awarded highlight.
// Keep winner and highlight once on the wire, even during the ceremony.
type Packed = Omit<State, 'players' | 'winner' | 'highlight'> & { players: Player[keyof Player][][] }
export function encode(state: State) {
  const { winner, highlight, players, events, ...rest } = state
  // Only include recent contacts. Several packets cover each event even at 20 Hz.
  const recent = events.filter((e) => state.time - Math.floor(e.seq / 8) * dt < 0.65)
  const packet: Packed = { ...rest, events: recent, players: players.map((p) => keys.map((k) => p[k])) }
  return JSON.stringify({ state: packet }, (_, v) =>
    typeof v === 'number' ? Math.round(v * 1000) / 1000 : v,
  )
}
export function decode(packet: Packed): State {
  return {
    ...packet,
    winner: packet.result?.winner ?? -1,
    highlight: packet.result?.highlight ?? '',
    players: packet.players.map((values) => {
      const p = Object.fromEntries(keys.map((k, i) => [k, values[i]])) as Player
      p.grip = p.gripStep * dt
      return p
    }),
  }
}
