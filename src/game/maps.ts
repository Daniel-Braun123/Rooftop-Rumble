export type Surface = {
  x: number
  z: number
  w: number
  d: number
  y: number
  at: number
  slopeX?: number
  slopeZ?: number
}

export type Cover = Omit<Surface, 'at' | 'slopeX' | 'slopeZ'> & { height: number }
export type Spawn = readonly [x: number, z: number]

type ArenaMap = {
  title: string
  hint: string
  deck: string
  upper: string
  trim: string
  spawn: readonly Spawn[]
  surfaces: Surface[]
  covers: Cover[]
  pulse?: boolean
}

const slab = (x: number, z: number, w: number, d: number, y = 0, at = Infinity): Surface => ({
  x,
  z,
  w,
  d,
  y,
  at,
})

// Each character is a four-metre slab. A digit refers to a collapse time.
function grid(rows: string[], times: number[]) {
  return rows.flatMap((row, j) =>
    [...row].flatMap((cell, i) =>
      cell === '.'
        ? []
        : [slab(i * 4 - 8, j * 4 - 8, 4, 4, 0, cell === '#' ? Infinity : times[Number(cell) - 1])],
    ),
  )
}

function cover(x: number, z: number, w: number, d: number, y = 0): Cover[] {
  return [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: sx * x, z: sz * z, w, d, y, height: 1.7 })))
}

export const mirroredSpawns = (x: number, z: number): readonly Spawn[] => [
  [-x, -z],
  [x, -z],
  [x, z],
  [-x, z],
]

const werftHeight = 4
const garageHeight = 3.6

export const newMaps = {
  werft: {
    title: 'Kranwerft',
    hint: 'Zwei Rampen führen auf die Hochtrasse. Unten brechen später Teile der Querverbindung weg.',
    deck: '#385a65',
    upper: '#617b83',
    trim: '#ffac50',
    spawn: mirroredSpawns(5.5, 6.7),
    surfaces: [
      ...grid(['#####', '##.##', '#212#', '##.##', '#####'], [11, 33]),
      slab(-4.4, 0, 4.4, 11.6, werftHeight),
      slab(4.4, 0, 4.4, 11.6, werftHeight),
      slab(0, 0, 4.4, 4, werftHeight),
      ...[-1, 1].map((side) => ({
        ...slab(0, side * 4, 3.6, 4, werftHeight / 2),
        slopeZ: (-side * werftHeight) / 4,
      })),
    ],
    covers: [...cover(5.4, 3.2, 1.15, 1.65), ...cover(4.6, 3.6, 1.25, 1.15, werftHeight)],
  },
  parkdeck: {
    title: 'Parkdeck',
    hint: 'Zwei Auffahrten führen zum oberen Rundkurs. Durchs Atrium geht es per Abkürzung zurück nach unten.',
    deck: '#46506c',
    upper: '#626987',
    trim: '#8cebd7',
    spawn: mirroredSpawns(6.6, 4.8),
    surfaces: [
      ...grid(['.222.', '#####', '..#..', '#####', '.122.'], [10.5, 38]),
      slab(0, -4.4, 11.4, 4.8, garageHeight),
      slab(0, 4.4, 11.4, 4.8, garageHeight),
      ...[-1, 1].flatMap((side) => [
        slab(side * 9, 0, 2, 4),
        slab(side * 2.45, 0, 2.5, 4, garageHeight),
        { ...slab(side * 5.85, 0, 4.3, 3.8, garageHeight / 2), slopeX: (-side * garageHeight) / 4.3 },
      ]),
    ],
    covers: [...cover(4.1, 4.1, 1.8, 0.9), ...cover(3.9, 4.6, 1.35, 1.3, garageHeight)],
  },
  frachtkai: {
    title: 'Frachtkai',
    hint: 'Drei Querungen über den Graben. Erst fällt die hintere Brücke, dann die vordere. Die Mitte bleibt.',
    deck: '#635646',
    upper: '#635646',
    trim: '#f4cd69',
    spawn: mirroredSpawns(7, 4.8),
    surfaces: [...grid(['##1##', '##.##', '##.##', '##.##', '##2##'], [13, 26]), slab(0, 0, 4, 2.6)],
    covers: cover(4.7, 4.1, 1.5, 2.6),
  },
  radar: {
    title: 'Radarstation',
    hint: 'Die Druckwelle geht vom Zentrum aus. Such Deckung hinter den Schaltschränken.',
    deck: '#475965',
    upper: '#475965',
    trim: '#c4b8ff',
    spawn: mirroredSpawns(4.7, 4.7),
    surfaces: grid(['..1..', '.###.', '2###2', '.###.', '..1..'], [11, 44]),
    covers: cover(2.7, 2.7, 1.35, 1.35),
    pulse: true,
  },
} satisfies Record<string, ArenaMap>

export type NewMapId = keyof typeof newMaps
export type MapId = 'baustellendach' | NewMapId
export const allMapIds: readonly MapId[] = ['baustellendach', ...(Object.keys(newMaps) as NewMapId[])]
// Temporarily keep the two-storey arenas out of training and multiplayer.
const disabledMaps = new Set<MapId>(['werft', 'parkdeck'])
export const mapIds: readonly MapId[] = allMapIds.filter((id) => !disabledMaps.has(id))

export function inside(area: Pick<Surface, 'x' | 'z' | 'w' | 'd'>, x: number, z: number, margin = 0) {
  return (
    Math.abs(x - area.x) <= area.w / 2 + margin + 1e-8 && Math.abs(z - area.z) <= area.d / 2 + margin + 1e-8
  )
}

export function surfaceHeight(surface: Surface, x: number, z: number) {
  return surface.y + (x - surface.x) * (surface.slopeX ?? 0) + (z - surface.z) * (surface.slopeZ ?? 0)
}

export const coverRadius = 0.38

export function hitsCover(covers: Cover[], x: number, z: number, y: number) {
  return covers.some((c) => y < c.y + c.height && y + 1.65 > c.y && inside(c, x, z, coverRadius))
}

export function coverBetween(covers: Cover[], x: number, z: number, toX: number, toZ: number, y: number) {
  return coverEntry(covers, x, z, toX, toZ, y) !== Infinity
}

export function coverEntry(covers: Cover[], x: number, z: number, toX: number, toZ: number, y: number) {
  let first = Infinity
  next: for (const c of covers) {
    if (y < c.y || y > c.y + c.height) continue
    // Clip the contact ray to both horizontal bounds of the cover.
    let enter = 0
    let exit = 1
    for (const [from, to, center, half] of [
      [x, toX, c.x, c.w / 2],
      [z, toZ, c.z, c.d / 2],
    ]) {
      if (from === to) {
        if (Math.abs(from - center) > half) continue next
        continue
      }
      const a = (center - half - from) / (to - from)
      const b = (center + half - from) / (to - from)
      enter = Math.max(enter, Math.min(a, b))
      exit = Math.min(exit, Math.max(a, b))
      if (enter > exit) continue next
    }
    first = Math.min(first, enter)
  }
  return first
}
