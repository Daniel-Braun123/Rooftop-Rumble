import * as T from 'three'
import { bake, cube, orb, solid } from './solid'
import { newMaps, type NewMapId, type Cover } from './maps'
import { pulseAt } from './rounds'

const steel = '#354958',
  black = '#142534',
  edge = '#98b0bc',
  ivory = '#fff0c8'
const drum = new T.CylinderGeometry(0.5, 0.5, 1, 24).rotateZ(Math.PI / 2)
const winding = new T.TorusGeometry(0.378, 0.044, 6, 24).rotateY(Math.PI / 2)

// Model in metres, centred on the collision footprint. Each static assembly
// becomes one vertex-coloured draw. Only the radar lens changes with time.
function build(id: NewMapId, c: Cover) {
  const group = new T.Group()
  const { w, d, height: h } = c
  const shape = (
    g: T.BufferGeometry,
    col: string,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    l: number,
  ) => solid(group, g, col, x, y, z, a, b, l)
  const box = (col: string, x: number, y: number, z: number, a: number, b: number, l: number) =>
    shape(cube, col, x, y, z, a, b, l)
  const sides = [-1, 1]
  if (id === 'werft') {
    const gold = '#ffa539'
    box(steel, 0, 0.285, 0, w - 0.026, 0.57, d - 0.026)
    box(gold, 0, 0.58, 0, w, 0.095, d)
    const radius = Math.min(0.49, d * 0.44)
    shape(drum, black, 0, 1.12, 0, w * 0.85, radius * 1.52, radius * 1.52)
    for (let i = -4; i <= 4; i++)
      shape(winding, i % 2 ? edge : ivory, i * w * 0.073, 1.12, 0, w * 0.92, radius * 2, radius * 2)
    for (const s of sides) {
      shape(drum, gold, s * w * 0.377, 1.12, 0, 0.078, 2 * radius, 2 * radius)
      box(steel, s * (w / 2 - 0.078), 0.9, 0, 0.135, 0.72, d * 0.92)
      shape(drum, steel, s * (w / 2 - 0.078), 1.2, 0, 0.15, 1, 1)
      shape(drum, gold, s * (w / 2 - 0.045), 1.18, 0, 0.09, 0.43, 0.43)
      for (const z of [-0.26, 0.26]) shape(drum, edge, s * (w / 2 - 0.022), 0.82, z, 0.044, 0.086, 0.086)
      shape(drum, black, s * (w / 2 - 0.014), 1.18, 0, 0.028, 0.21, 0.21)
      box(black, 0, 0.274, s * (d / 2 - 0.012), w * 0.73, 0.14, 0.024)
      box(edge, 0, 0.44, s * (d / 2 - 0.025), w * 0.52, 0.06, 0.05)
    }
  } else if (id === 'parkdeck') {
    const paint = c.y ? '#68e6cf' : '#f9b36b'
    box('#a2aab0', 0, 0.41, 0, w - 0.027, 0.46, d - 0.027)
    box(steel, 0, 0.095, 0, w, 0.19, d)
    box(black, 0, 1.056, 0, w * 0.8, 0.85, d * 0.79)
    for (const s of sides) {
      for (let i = 0; i < 5; i++)
        box(edge, 0, 0.73 + i * 0.15, s * d * 0.404, w * 0.77, 0.061, 0.123).rotation.x = 0.31 * s
      box(steel, s * w * 0.408, 1.07, 0, w * 0.07, 0.91, d * 0.89)
    }
    box(paint, 0, 1.491, 0, w * 0.955, 0.085, d * 0.95)
    box('#c6d2d7', 0, 1.61, 0, w, 0.145, d)
    box(steel, 0, 1.687, 0, w * 0.74, 0.013, d * 0.7)
    const n = c.y ? 2 : 1
    for (let i = 0; i < n; i++) box(paint, (i - (n - 1) / 2) * 0.24, 1.697, 0, 0.13, 0.006, d * 0.49)
  } else if (id === 'frachtkai') {
    const gold = '#ffad25'
    box('#884a32', 0, 0.835, 0, w - 0.08, 1.57, d - 0.08)
    for (let i = -3; i <= 3; i++)
      box(i % 2 ? '#b46e42' : '#c8844e', 0, 1.621, i * d * 0.135, w - 0.14, 0.061, d * 0.125)
    for (const s of sides) {
      for (const t of sides) {
        box(steel, s * (w / 2 - 0.083), 0.85, t * (d / 2 - 0.094), 0.143, h, 0.162)
        for (const y of [0.14, 1.53]) box(edge, s * (w / 2 - 0.14), y, t * (d / 2 - 0.09), 0.28, 0.17, 0.18)
      }
      for (const y of [0.076, 1.587]) box(steel, s * (w / 2 - 0.045), y, 0, 0.075, 0.144, d - 0.045)
      // Recessed planks and diagonal braces are inset from the steel corners.
      for (let j = 0; j < 5; j++)
        box(j % 2 ? '#b46e42' : '#c8844e', 0, 0.293 + j * 0.258, s * (d / 2 - 0.04), w - 0.3, 0.249, 0.036)
      box('#71432c', 0, 0.81, s * (d / 2 - 0.019), 0.117, 1.58, 0.027).rotation.z = 0.73 * s
      const z = s * d * 0.254
      box(black, 0, 1.65, z, w - 0.024, 0.027, 0.222)
      box(gold, 0, 1.668, z, w - 0.018, 0.024, 0.151)
      for (const t of sides) {
        box(gold, t * (w / 2 - 0.043), 0.846, z, 0.047, 1.67, 0.147)
        box(black, t * (w / 2 - 0.034), 1.21, z, 0.049, 0.381, 0.258)
        box(ivory, t * (w / 2 - 0.02), 1.21, z, 0.04, 0.221, 0.209)
        box(black, t * 0.45, 1.68, z, 0.24, 0.019, 0.254)
        box(ivory, t * 0.45, 1.693, z, 0.129, 0.014, 0.153)
      }
    }
  } else {
    box(steel, 0, 0.102, 0, w, 0.204, d)
    box('#797e9c', 0, 0.802, 0, w - 0.078, 1.29, d - 0.138)
    box(black, 0, 0.815, d * 0.45, 1.13, 1.133, 0.059)
    box('#b5bace', 0, 0.815, d * 0.47, 1.056, 1.07, 0.034)
    box(black, 0.334, 0.86, d * 0.482, 0.076, 0.24, 0.032)
    for (let i = 0; i < 4; i++) box(steel, -0.09, 0.43 + 0.086 * i, d * 0.482, 0.56, 0.042, 0.032)
    box(black, 0, 1.445, 0, w - 0.025, 0.1, d - 0.025)
    box('#ffb241', 0, 0.992, d * 0.483, 0.348, 0.161, 0.03)
    for (const s of sides) {
      box(steel, s * 0.47, 1.278, d * 0.482, 0.067, 0.067, 0.032)
      box(black, s * 0.636, 0.82, 0, 0.039, 0.92, 0.92)
      for (let i = 0; i < 6; i++) box('#737392', s * 0.655, 0.504 + i * 0.123, 0, 0.034, 0.067, 0.78)
    }
    box('#b6aef6', 0, 1.509, 0, w, 0.044, d)
    for (let i = 0; i < 5; i++) box(steel, -0.242, 1.54, (i - 2) * 0.157, 0.454, 0.022, 0.066)
    const path = new T.CatmullRomCurve3([
      new T.Vector3(-0.44, 1.13, 0.63),
      new T.Vector3(-0.555, 0.86, 0.63),
      new T.Vector3(-0.548, 0.29, 0.63),
      new T.Vector3(-0.44, 0.15, 0.6),
    ])
    shape(orb, steel, -0.44, 1.13, 0.62, 0.148, 0.148, 0.109)
    shape(new T.TubeGeometry(path, 10, 0.041, 6), black, 0, 0, 0, 1, 1, 1)
    shape(orb, steel, 0.31, 1.533, 0.09, 0.49, 0.21, 0.49)
  }
  bake(group, true)
  return group.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
}
export function makeCovers(id: NewMapId, group: T.Group) {
  const templates = new Map<string, ReturnType<typeof build>>()
  const off = new T.MeshBasicMaterial({ color: '#78f7df' }),
    on = new T.MeshBasicMaterial({ color: '#ff6a17' })
  const ghost = off.clone()
  ghost.transparent = true
  ghost.depthWrite = false
  ghost.opacity = 0.18
  const faded = new T.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    roughness: 0.79,
    metalness: 0.12,
  })
  const entries = newMaps[id].covers.map((c) => {
    const key = c.w + '/' + c.d + '/' + c.y
    if (!templates.has(key)) templates.set(key, build(id, c))
    const mesh = templates.get(key)!.clone()
    const opaque = mesh.material
    mesh.position.set(c.x, c.y, c.z)
    group.add(mesh)
    const light = id === 'radar' ? new T.Mesh(orb, off) : undefined
    if (light) {
      light.position.set(0.31, 1.607, 0.09)
      light.scale.set(0.351, 0.186, 0.351)
      mesh.add(light)
    }
    const bounds = new T.Box3(
      new T.Vector3(c.x - c.w / 2, c.y, c.z - c.d / 2),
      new T.Vector3(c.x + c.w / 2, c.y + c.height, c.z + c.d / 2),
    )
    return { bounds, mesh, opaque, light }
  })
  const ray = new T.Ray(),
    hit = new T.Vector3(),
    target = new T.Vector3()
  return (time: number, eye: T.Vector3, players: { x: number; y: number; z: number }[]) => {
    const pulse = pulseAt(1, time, id)
    for (const { bounds, mesh, opaque, light } of entries) {
      const hidden = players.some((p) => {
        for (const y of [0.56, 1.25, 2.1]) {
          target.set(p.x, p.y + y, p.z)
          ray.set(eye, ray.direction.subVectors(target, eye).normalize())
          if (ray.intersectBox(bounds, hit) && eye.distanceToSquared(hit) < eye.distanceToSquared(target))
            return true
        }
        return false
      })
      mesh.material = hidden ? faded : opaque
      if (light) light.material = hidden ? ghost : pulse && pulse.age < 0 ? on : off
    }
  }
}
