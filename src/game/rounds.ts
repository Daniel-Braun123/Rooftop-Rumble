import {
  inside,
  mirroredSpawns,
  newMaps,
  surfaceHeight,
  type Cover,
  type MapId,
  type Surface,
} from './maps.ts'

// Shared, deterministic geometry and hazards. Multiple rooms can run different layouts concurrently.
export const waves = [12, 19, 26, 33, 44, 52]
export const duration = 60
export const waterLevel = -6
export const warningLead = 2
export function warningAt(at: number, time: number) {
  return time >= at - warningLead && time < at
}
export function collapseWarning(id: MapId, time: number) {
  const at = collapseTimes(id).find((t) => warningAt(t, time))
  if (at === undefined) return ''
  const first = collapseTimes(id)[0] === at
  const zone = {
    baustellendach: '',
    werft: first ? 'Hofmitte' : 'Hofseiten',
    parkdeck: first ? 'Vorne links · 01' : 'Außenrand · 01',
    frachtkai: first ? 'Hintere Brücke' : 'Vordere Brücke',
    radar: first ? 'Vorne & hinten' : 'Seitenarme',
  }[id]
  return (zone ? zone + ' · ' : '') + 'Einsturz in ' + Math.ceil(at - time) + ' s'
}
export const modes = [
  { title: 'Abriss', hint: 'Die Ecken fallen zuerst', gravity: 24, grip: 1, pulse: false, tint: 0xffffff },
  {
    title: 'Druckwelle',
    hint: 'Spring über die orange Welle',
    gravity: 24,
    grip: 1,
    pulse: true,
    tint: 0xffd4bc,
  },
  {
    title: 'Glatteis',
    hint: 'Früher bremsen und die Kante meiden',
    gravity: 24,
    grip: 0.31,
    pulse: false,
    tint: 0xaddefd,
  },
  {
    title: 'Mondflug',
    hint: 'Lange Sprünge für den Aufprall nutzen',
    gravity: 15,
    grip: 1,
    pulse: false,
    tint: 0xdac6ff,
  },
]
const patterns = [
  [1, 2, 3, 4, 1, 4, 5, 6, 5, 2, 3, 6, 0, 6, 3, 2, 5, 6, 5, 4, 1, 4, 3, 2, 1],
  [3, 2, 1, 4, 3, 4, 5, 6, 5, 2, 1, 6, 0, 6, 1, 2, 5, 6, 5, 4, 3, 4, 1, 2, 3],
  [1, 1, 2, 2, 3, 4, 5, 6, 5, 3, 4, 6, 0, 6, 4, 3, 5, 6, 5, 4, 3, 2, 2, 1, 1],
  [4, 1, 3, 1, 4, 2, 6, 5, 6, 2, 3, 5, 0, 5, 3, 2, 6, 5, 6, 2, 4, 1, 3, 1, 4],
]
const layouts: Surface[][] = patterns.map((row) =>
  row.map((wave, i) => ({
    x: (i % 5) * 4 - 8,
    z: Math.floor(i / 5) * 4 - 8,
    w: 4,
    d: 4,
    y: 0,
    at: waves[wave - 1] ?? Infinity,
  })),
)
const index = (round: number) => Math.max(0, round - 1) % modes.length
export const mode = (round: number) => modes[index(round)]
export const layout = (round: number) => layouts[index(round)]
export function floor(x: number, z: number, t: number, round = 1) {
  return (
    Math.abs(x) < 10 &&
    Math.abs(z) < 10 &&
    layout(round)[Math.floor((z + 10) / 4) * 5 + Math.floor((x + 10) / 4)].at > t
  )
}

const originalSpawns = mirroredSpawns(4, 4)
const noCover: Cover[] = []
const standardRules = { gravity: 24, grip: 1 }
const newMapTimes = {
  werft: collapseSchedule(newMaps.werft.surfaces),
  parkdeck: collapseSchedule(newMaps.parkdeck.surfaces),
  frachtkai: collapseSchedule(newMaps.frachtkai.surfaces),
  radar: collapseSchedule(newMaps.radar.surfaces),
}

function collapseSchedule(surfaces: Surface[]) {
  return [...new Set(surfaces.map((s) => s.at).filter(Number.isFinite))].sort((a, b) => a - b)
}

export const surfacesFor = (id: MapId, round: number) =>
  id === 'baustellendach' ? layout(round) : newMaps[id].surfaces
export const spawnsFor = (id: MapId) => (id === 'baustellendach' ? originalSpawns : newMaps[id].spawn)
export const coversFor = (id: MapId) => (id === 'baustellendach' ? noCover : newMaps[id].covers)
export const rulesFor = (id: MapId, round: number) => (id === 'baustellendach' ? mode(round) : standardRules)
export const collapseTimes = (id: MapId) => (id === 'baustellendach' ? waves : newMapTimes[id])

export function groundHeight(id: MapId, round: number, x: number, z: number, t: number, ceiling: number) {
  if (id === 'baustellendach') return ceiling >= 0 && floor(x, z, t, round) ? 0 : undefined
  let best: number | undefined
  for (const s of newMaps[id].surfaces) {
    if (t >= s.at || !inside(s, x, z)) continue
    const height = surfaceHeight(s, x, z)
    if (height <= ceiling && (best === undefined || height > best)) best = height
  }
  return best
}

export function isGrounded(
  id: MapId,
  round: number,
  p: { x: number; z: number; y: number; vy: number },
  t: number,
) {
  if (p.vy !== 0) return false
  const ground = groundHeight(id, round, p.x, p.z, t, p.y + 0.008)
  return ground !== undefined && Math.abs(ground - p.y) <= 0.008
}

export const pulseHalfWidth = 0.39
// 1.4 s warning, then a growing wave that can be jumped or dodged.
export function pulseAt(round: number, t: number, id: MapId = 'baustellendach') {
  if (id === 'baustellendach' ? !mode(round).pulse : id !== 'radar' || !newMaps.radar.pulse) return
  const at = [6, 15, 22, 29, 38, 48, 55].find((v) => t >= v - 1.4 && t < v + 2.45)
  if (!at) return
  return { at, age: t - at, radius: Math.max(0, t - at) * 6 }
}
