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
  function burst(x: number, y: number, z: number, kind: 'slab' | 'hit' | 'land', dx = 0, dz = 0) {
    const slab = kind === 'slab',
      hit = kind === 'hit'
    for (let i = 0; i < (slab ? 14 : hit ? 8 : 6); i++) {
      const p = particles[cursor]
      cursor = (cursor + 1) % capacity
      const angle = rand() * Math.PI * 2,
        spread = slab ? 1.85 : hit ? 0.21 : 0.35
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
