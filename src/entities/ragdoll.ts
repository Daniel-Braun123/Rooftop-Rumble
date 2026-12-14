import { Vector3 as V, Quaternion as Q, Matrix4, type Object3D } from 'three'
import { groundHeight, rulesFor } from '../game/rounds.ts'
import type { MapId } from '../game/maps.ts'
import type { Player } from '../game/arena.ts'
import type { crew } from './crew'

// Position-based skeleton in world metres. The authoritative capsule drives the
// centre of mass. Client-only limbs can tumble without altering a network result.
type Rig = ReturnType<typeof crew>
const step = 1 / 120
const radii = [
  0.245, 0.3, 0.215, 0.18, 0.18, 0.155, 0.155, 0.135, 0.135, 0.17, 0.17, 0.125, 0.125, 0.11, 0.11,
]
const masses = [0.24, 0.32, 0.68, 0.4, 0.4, 0.84, 0.84, 1, 1, 0.5, 0.5, 1, 1, 1.18, 1.18]
const down = new V(0, -1, 0),
  up = new V(0, 1, 0)
export function ragdoll({ root, hips, body, head, limbs }: Rig) {
  const [a, b] = limbs
  const points = [
    hips,
    body,
    head,
    a.leg,
    b.leg,
    a.shin,
    b.shin,
    a.shoe,
    b.shoe,
    a.arm,
    b.arm,
    a.elbow,
    b.elbow,
    a.elbow,
    b.elbow,
  ]
  const nodes = [hips, body, head, ...limbs.flatMap((l) => [l.leg, l.shin, l.shoe, l.arm, l.elbow])]
  const saved = nodes.map(() => new Q()),
    hipRest = new V()
  const x = radii.map(() => new V()),
    last = radii.map(() => new V())
  const diff = new V(),
    temp = new V(),
    dir = new V(),
    side = new V(),
    forward = new V(),
    parent = new Q(),
    q = new Q(),
    basis = new Matrix4()
  const links: { a: number; b: number; min: number; max: number }[] = []
  let live = false,
    applied = false,
    bank = 0,
    weight = 0,
    serial = -1,
    age = 0
  function link(a: number, b: number, min = 0, max = min) {
    if (!min) min = max = x[a].distanceTo(x[b])
    links.push({ a, b, min, max })
  }
  function start(p: Player, fall: boolean) {
    root.updateMatrixWorld(true)
    for (let i = 0; i < x.length; i++) {
      points[i].getWorldPosition(x[i])
      if (i === 1) x[i].lerp(head.getWorldPosition(temp), 0.66)
      if (i >= 13) points[i].localToWorld(x[i].set(0, -0.32, 0.018))
      const high = i === 2 || i === 1 || i === 9 || i === 10,
        leg = i >= 5 && i <= 8
      const k = fall ? (high ? 1.45 : 0.45) : high ? 1.6 : leg ? 0.35 : 0.91
      const spin = (i % 2 === 0 ? 1 : -1) * (fall ? 1.65 : 1.12)
      temp.set(p.vx * k + spin * 0.6, p.vy * (high ? 1.1 : 0.7) + spin, p.vz * k + spin)
      if (fall) temp.addScaledVector(dir.set(p.dx, 0, p.dz), high ? 2.9 : -1.2)
      last[i].copy(x[i]).addScaledVector(temp, -step)
    }
    links.length = 0
    // Cross braces prevent the rib cage and pelvis folding through each other.
    for (const [i, j] of [
      [0, 1],
      [1, 2],
      [0, 3],
      [0, 4],
      [3, 4],
      [9, 10],
      [1, 9],
      [1, 10],
      [3, 9],
      [4, 10],
      [3, 10],
      [4, 9],
      [0, 9],
      [0, 10],
      [3, 1],
      [4, 1],
    ])
      link(i, j)
    link(0, 2, 0.83, 1.06)
    for (let k = 0; k < 2; k++) {
      link(3 + k, 5 + k)
      link(5 + k, 7 + k)
      link(9 + k, 11 + k)
      link(11 + k, 13 + k)
      // Joint limits on flexion, extension and crossing the midline.
      link(3 + k, 7 + k, 0.52, 1.07)
      link(9 + k, 13 + k, 0.29, 0.82)
      link(5 + k, 1, 0.8, 1.37)
      link(2, 9 + k, 0.35, 0.67)
      link(11 + k, 0, 0.38, 1.18)
      link(13 + k, 0, 0.32, 1.63)
    }
    link(5, 6, 0.26, 1.28)
    link(7, 8, 0.2, 1.95)
    link(11, 12, 0.45, 1.75)
    age = bank = 0
    serial = p.impulse
    live = true
  }
  function integrate(round: number, t: number, gravity: number, fall: boolean, mapId: MapId) {
    for (let i = 0; i < x.length; i++) {
      diff.subVectors(x[i], last[i]).multiplyScalar(0.993)
      last[i].copy(x[i])
      x[i].add(diff)
      x[i].y -= gravity * step * step
    }
    // Retain momentum but keep the pelvis close to the server's trajectory.
    for (let pass = 0; pass < 6; pass++) {
      const hip = x[0]
      hip.x += (root.position.x - hip.x) * 0.115
      hip.z += (root.position.z - hip.z) * 0.115
      const h = root.position.y + (fall ? 0.85 : Math.max(0.27, 1.12 - age * 2.35))
      hip.y += (h - hip.y) * 0.071
      for (const l of links) {
        diff.subVectors(x[l.b], x[l.a])
        const d = diff.length()
        if (d < 0.0001 || (d >= l.min && d <= l.max)) continue
        const correction = (d - (d < l.min ? l.min : l.max)) / (d * (masses[l.a] + masses[l.b]))
        x[l.a].addScaledVector(diff, correction * masses[l.a])
        x[l.b].addScaledVector(diff, -correction * masses[l.b])
      }
      for (let i = 0; i < x.length; i++) {
        const pos = x[i],
          prev = last[i]
        const height = groundHeight(mapId, round, pos.x, pos.z, t, prev.y + 0.08)
        if (height === undefined || pos.y >= height + radii[i]) continue
        const dy = pos.y - prev.y
        pos.y = height + radii[i]
        prev.y = pos.y + Math.min(0, dy) * 0.19
        prev.x += (pos.x - prev.x) * 0.24
        prev.z += (pos.z - prev.z) * 0.24
      }
    }
    age += step
  }
  function restore() {
    if (!applied) return
    nodes.forEach((node, i) => node.quaternion.copy(saved[i]))
    hips.position.copy(hipRest)
    applied = false
  }
  function aim(bone: Object3D, i: number, j: number, axis = down) {
    bone.parent!.getWorldQuaternion(parent).invert()
    dir.subVectors(x[j], x[i]).normalize().applyQuaternion(parent)
    q.setFromUnitVectors(axis, dir)
    bone.quaternion.slerp(q, weight)
  }
  function solve(
    p: Player,
    round: number,
    t: number,
    delta: number,
    reset: boolean,
    mapId: MapId = 'baustellendach',
  ) {
    const fall = p.y < -0.12 && p.hang <= 0 && p.climb <= 0
    const hit = p.stun > 0 && p.action === 'hit'
    if (reset || p.hang > 0 || p.climb > 0 || p.held >= 0) {
      live = false
      weight = 0
    }
    if ((hit || fall) && (!live || p.impulse !== serial)) start(p, fall)
    if (!live) return
    weight = hit || fall ? Math.min(1, weight + delta * 14) : Math.max(0, weight - delta * 5.6)
    if (!weight) {
      live = false
      return
    }
    bank += Math.min(0.067, delta)
    const g = rulesFor(mapId, round).gravity
    while (bank >= step) {
      integrate(round, t, g, fall, mapId)
      bank -= step
    }
    nodes.forEach((node, i) => saved[i].copy(node.quaternion))
    hipRest.copy(hips.position)
    applied = true
    hips.position.lerp(root.worldToLocal(temp.copy(x[0])), weight)
    dir.subVectors(x[1], x[0]).normalize()
    side.subVectors(x[10], x[9]).normalize()
    forward.crossVectors(side, dir).normalize()
    side.crossVectors(dir, forward).normalize()
    q.setFromRotationMatrix(basis.makeBasis(side, dir, forward))
    q.premultiply(root.getWorldQuaternion(parent).invert())
    hips.quaternion.slerp(q, weight)
    body.quaternion.slerp(q.identity(), weight)
    aim(head, 1, 2, up)
    limbs.forEach((l, i) => {
      aim(l.leg, 3 + i, 5 + i)
      aim(l.shin, 5 + i, 7 + i)
      aim(l.arm, 9 + i, 11 + i)
      aim(l.elbow, 11 + i, 13 + i)
      l.shoe.quaternion.slerp(q.identity(), weight)
    })
  }
  return {
    restore,
    solve,
    get active() {
      return live
    },
    get nodes() {
      return x
    },
  }
}
