import * as T from 'three'
import { createSeededRandom } from '../utils/random'

export function debris(scene: T.Object3D) {
  const capacity = 96,
    rand = createSeededRandom(626)
  const mesh = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshLambertMaterial(), capacity)
  mesh.frustumCulled = false
  scene.add(mesh)
  const particles = Array.from({ length: capacity }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 1,
    life: 0,
    r: 0,
    color: new T.Color(),
  }))
  const transform = new T.Object3D()
  let cursor = 0
  function burst(
    x: number,
    y: number,
    z: number,
    kind: 'slab' | 'hit' | 'land' | 'grit',
    dx = 0,
    dz = 0,
    sparse = false,
  ) {
    const grit = kind === 'grit'
    const slab = kind === 'slab',
      hit = kind === 'hit'
    for (let i = 0; i < (sparse ? 3 : slab ? 14 : hit ? 8 : 6); i++) {
      const p = particles[cursor]
      cursor = (cursor + 1) % capacity
      const angle = rand() * Math.PI * 2,
        spread = grit ? 0.045 : slab ? 1.85 : hit ? 0.21 : 0.35
      const speed = (slab ? 2 : hit ? 2.9 : 1.55) * (0.45 + rand())
      p.x = x + Math.sin(angle) * spread
      p.z = z + Math.cos(angle) * spread
      p.y = y + 0.12 + rand() * 0.16
      p.vx = Math.sin(angle) * speed + dx
      p.vz = Math.cos(angle) * speed + dz
      p.vy = (slab ? 1.8 : hit ? 2.9 : 1.35) * rand()
      p.age = 0
      p.life = slab ? 0.62 + rand() * 0.38 : 0.22 + rand() * 0.14
      p.r = slab ? 0.075 + rand() * 0.13 : 0.032 + rand() * 0.065
      if (grit) {
        p.y = y + 0.035
        p.r = 0.041 + rand() * 0.044
        p.vy += 1.35
        p.life = 0.46
      }
      p.color.set(slab ? (i % 3 ? '#a29b87' : '#677578') : hit ? (i % 2 ? '#ffbf63' : '#fff3c9') : '#d9c6a9')
    }
  }
  function draw(delta: number, clear: boolean) {
    let n = 0
    for (const p of particles) {
      if (clear) p.life = 0
      p.age += delta
      if (p.age >= p.life) continue
      p.vy -= 13 * delta
      p.x += p.vx * delta
      p.z += p.vz * delta
      p.y += p.vy * delta
      const scale = p.r * (1 - (p.age / p.life) ** 2)
      transform.position.set(p.x, p.y, p.z)
      transform.rotation.set(p.age * 4, p.age * 5 + n, 0)
      transform.scale.set(scale, scale * 0.64, scale * 1.28)
      transform.updateMatrix()
      mesh.setMatrixAt(n, transform.matrix)
      mesh.setColorAt(n++, p.color)
    }
    mesh.count = n
    mesh.visible = n > 0
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
  return { burst, draw }
}

import type { Reaction } from './arena'
import { waterLevel } from './rounds'

// Four reusable crowns share their curved spray, drops and foam geometry.
export function splashes(scene: T.Object3D) {
  const jet = new T.CylinderGeometry(0.025, 0.24, 1, 6, 6)
  const pos = jet.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) + 0.5
    pos.setXYZ(i, pos.getX(i), t, pos.getZ(i) + 0.48 * t * t)
  }
  jet.computeVertexNormals()
  const foam = new T.TorusGeometry(1, 0.052, 5, 48)
  const droplet = new T.IcosahedronGeometry(1, 0)
  const white = new T.MeshBasicMaterial({ color: 0xe1ffff })
  const spray = new T.MeshLambertMaterial({ color: 0x72e7ff, flatShading: true })
  const slots = Array.from({ length: 4 }, () => {
    const root = new T.Group()
    const jets = new T.InstancedMesh(jet, spray, 10)
    const drops = new T.InstancedMesh(droplet, white, 16)
    jets.frustumCulled = drops.frustumCulled = false
    const rings = [0, 1].map(() => {
      const m = new T.Mesh(
        foam,
        new T.MeshBasicMaterial({ color: 0xc2ffff, transparent: true, depthWrite: false }),
      )
      m.rotation.x = Math.PI / 2
      return m
    })
    root.add(jets, drops, ...rings)
    root.visible = false
    scene.add(root)
    return { root, jets, drops, rings, age: 1, drift: 0 }
  })
  const tmp = new T.Object3D()
  function start(e: Reaction) {
    const v = slots[e.id]
    v.age = 0
    v.root.position.set(e.x, waterLevel, e.z)
    v.root.rotation.y = Math.atan2(e.dx, e.dz)
    v.drift = Math.min(1, Math.hypot(e.dx, e.dz) / 7)
  }
  function draw(delta: number, low: boolean, reduce: boolean) {
    for (const v of slots) {
      const { jets, drops, rings, root } = v
      const t = (v.age += delta)
      root.visible = t < 0.86
      if (!root.visible) continue
      const height = Math.sin(Math.PI * Math.min(1, t / 0.56)) ** 0.65
      jets.count = low || reduce ? 6 : 10
      jets.visible = t < 0.56
      for (let i = 0; i < jets.count; i++) {
        const a = (i * Math.PI * 2) / jets.count
        const reach = 0.45 + t * (reduce ? 0.6 : 1.55)
        tmp.position.set(Math.sin(a) * reach, -0.14, Math.cos(a) * reach + v.drift * t)
        tmp.rotation.set(0, a, 0)
        tmp.scale.set(
          1.45 * height,
          (reduce ? 1 : 2.1) * height * (1 + 0.28 * Math.sin(i * 17) + 0.18 * Math.cos(a)),
          1.42,
        )
        tmp.updateMatrix()
        jets.setMatrixAt(i, tmp.matrix)
      }
      jets.instanceMatrix.needsUpdate = true
      drops.count = reduce ? 0 : low ? 7 : 16
      for (let i = 0; i < drops.count; i++) {
        const a = i * 2.4,
          r = 0.45 + (1.6 + (i % 4) * 0.6) * t
        const y = t * (7.2 + (i % 5) - 14 * t)
        tmp.position.set(Math.sin(a) * r, y, Math.cos(a) * r + v.drift * t)
        tmp.scale.set(0.07, 0.12, 0.07).multiplyScalar(Math.max(0, 1 - t))
        tmp.updateMatrix()
        drops.setMatrixAt(i, tmp.matrix)
      }
      drops.instanceMatrix.needsUpdate = true
      for (const [i, m] of rings.entries()) {
        const u = Math.max(0, (t - i * 0.12) / (0.86 - i * 0.12))
        const size = 0.46 + (reduce ? 1 : 2.1) * (1 - (1 - u) ** 2)
        m.visible = u > 0
        m.position.set(0, 0.17 + 0.08 * (1 - u), v.drift * u * 0.4)
        m.scale.set(size, size * (1 + v.drift * 0.19), 2 * (1 - u))
        m.material.opacity = (1 - u) ** 0.75
      }
    }
  }
  return {
    start,
    draw,
    clear: () => {
      for (const v of slots) v.age = 1
    },
  }
}
