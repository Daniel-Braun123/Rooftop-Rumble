import { player, type Player, type State } from './arena.ts'
// Same schema in both bundles. Round snapshots only at the transport boundary.
const keys = Object.keys(player(0, '')) as (keyof Player)[]
type Packed = Omit<State, 'players'> & { players: Player[keyof Player][][] }
export function encode(state: State) {
  const packet: Packed = { ...state, players: state.players.map((p) => keys.map((k) => p[k])) }
  return JSON.stringify({ state: packet }, (_, v) =>
    typeof v === 'number' ? Math.round(v * 1000) / 1000 : v,
  )
}
export function decode(packet: Packed): State {
  return {
    ...packet,
    players: packet.players.map((values) => Object.fromEntries(keys.map((k, i) => [k, values[i]])) as Player),
  }
}
