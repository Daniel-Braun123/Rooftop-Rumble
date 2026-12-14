import { hitsCover, inside, newMaps, surfaceHeight, type NewMapId } from './maps.ts'
import { collapseTimes, groundHeight } from './rounds.ts'

type Point = { x: number; y: number; z: number }
type Node = Point & { links: number[] }
const spacing = 0.6
const side = 33
const samplesPerLink = 6
const sampleStride = spacing / samplesPerLink
const grid = new Map<string, Node[]>()

function navigation(id: NewMapId, time: number) {
  const stage = collapseTimes(id).filter((t) => t <= time).length
  const key = id + stage
  const cached = grid.get(key)
  if (cached) return cached
  const { surfaces, covers } = newMaps[id]
  const nodes: Node[] = []
  const cells: number[][] = Array.from({ length: side * side }, () => [])
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const x = (i - 16) * spacing
      const z = (j - 16) * spacing
      for (const s of surfaces) {
        if (time >= s.at || !inside(s, x, z)) continue
        const y = surfaceHeight(s, x, z)
        const cell = cells[j * side + i]
        if (cell.some((n) => Math.abs(nodes[n].y - y) < 0.001) || hitsCover(covers, x, z, y)) continue
        cell.push(nodes.length)
        nodes.push({ x, y, z, links: [] })
      }
    }
  }
  for (const node of nodes) {
    const i = Math.round(node.x / spacing + 16)
    const j = Math.round(node.z / spacing + 16)
    for (const [di, dj] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      if (i + di < 0 || i + di >= side || j + dj < 0 || j + dj >= side) continue
      for (const index of cells[(j + dj) * side + i + di]) {
        const next = nodes[index]
        if (Math.abs(next.y - node.y) > spacing + 0.01) continue
        let height = node.y
        let connected = true
        // A short gap or a ramp's high side can lie between two adjacent grid nodes.
        for (let step = 1; step <= samplesPerLink; step++) {
          const x = node.x + di * step * sampleStride
          const z = node.z + dj * step * sampleStride
          const y = groundHeight(id, 1, x, z, time, height + sampleStride + 0.0001)
          if (y === undefined || Math.abs(y - height) > sampleStride + 0.0001 || hitsCover(covers, x, z, y)) {
            connected = false
            break
          }
          height = y
        }
        if (connected && Math.abs(height - next.y) < 0.001) node.links.push(index)
      }
    }
  }
  grid.set(key, nodes)
  return nodes
}

function nearest(nodes: Node[], point: Point) {
  let best = -1
  let distance = Infinity
  for (let i = 0; i < nodes.length; i++) {
    const v = nodes[i]
    const d = (v.x - point.x) ** 2 + (v.z - point.z) ** 2 + (v.y - point.y) ** 2 * 4
    if (d >= distance) continue
    best = i
    distance = d
  }
  return best
}

export function routeTo(id: NewMapId, time: number, from: Point, to: Point) {
  const nodes = navigation(id, time)
  const start = nearest(nodes, from)
  const end = nearest(nodes, to)
  if (start < 0 || end < 0) return []
  const previous = new Int32Array(nodes.length).fill(-1)
  const queue = [start]
  previous[start] = start
  for (let i = 0; i < queue.length; i++) {
    const n = queue[i]
    if (n === end) break
    for (const next of nodes[n].links) {
      if (previous[next] !== -1) continue
      previous[next] = n
      queue.push(next)
    }
  }
  if (previous[end] === -1) return [nodes[start]]
  const path = [nodes[end]]
  for (let n = end; n !== start;) {
    n = previous[n]
    path.push(nodes[n])
  }
  return path.reverse()
}
