// Shared, deterministic geometry and hazards. Multiple rooms can run different layouts concurrently.
export const waves = [12, 19, 26, 33, 44, 52]
export const duration = 60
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
const layouts = patterns.map((row) =>
  row.map((wave, i) => ({
    x: (i % 5) * 4 - 8,
    z: Math.floor(i / 5) * 4 - 8,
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
// 1.4 s warning, then a growing wave that can be jumped or dodged.
export function pulseAt(round: number, t: number) {
  if (!mode(round).pulse) return
  const at = [6, 15, 22, 29, 38, 48, 55].find((v) => t >= v - 1.4 && t < v + 2.45)
  if (!at) return
  return { at, age: t - at, radius: Math.max(0, t - at) * 6 }
}
