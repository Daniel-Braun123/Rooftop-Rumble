import * as T from 'three'
import { runner } from '../entities/runner.ts'
import { tiles, target, floor, type State } from './arena.ts'
import { createSeededRandom } from '../utils/random'
const rng = createSeededRandom(17)
function paint(kind: string) {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const b = c.getContext('2d')!
  b.fillStyle = kind === 'warn' ? '#e6532a' : '#929ca6'
  b.fillRect(0, 0, 512, 512)
  if (kind === 'warn') {
    b.fillStyle = '#ffc057'
    for (let i = -512; i < 512; i += 112) {
      b.beginPath()
      b.moveTo(i, 0)
      b.lineTo(i + 40, 0)
      b.lineTo(i + 552, 512)
      b.lineTo(i + 512, 512)
      b.fill()
    }
    b.strokeStyle = '#401f22'
    b.lineWidth = 5
    b.beginPath()
    b.moveTo(142, 0)
    for (let i = 0; i < 16; i++) b.lineTo(160 + rng() * 120 + i * 7, 32 * i)
    b.stroke()
  } else if (kind === 'stripe') {
    b.fillStyle = '#27333d'
    b.fillRect(0, 0, 512, 512)
    b.fillStyle = '#ffad26'
    for (let i = -512; i < 512; i += 128) {
      b.beginPath()
      b.moveTo(i, 0)
      b.lineTo(i + 64, 0)
      b.lineTo(i + 104, 512)
      b.lineTo(i + 40, 512)
      b.fill()
    }
  }
  for (let i = 0; i < 30000; i++) {
    b.fillStyle = rng() < 0.5 ? '#16253419' : '#ffffff1d'
    b.fillRect(rng() * 512, rng() * 512, rng() * 4 + 1, rng() * 3 + 1)
  }
  for (let i = 0; i < 60; i++) {
    b.fillStyle = '#27395110'
    b.fillRect(rng() * 512, rng() * 512, 1 + rng() * 65, 1 + rng() * 5)
  }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return new T.MeshLambertMaterial({ map: tex })
}
export function createScene() {
  const world = document.querySelector('#world')!
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65))
  world.prepend(renderer.domElement)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(34, 1, 0.1, 180)
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)
  scene.add(new T.HemisphereLight(0xddeaff, 0xa7a5c7, 1.77))
  const sun = new T.DirectionalLight(0xffe1b4, 2.04)
  sun.position.set(-15, 18, -10)
  scene.add(sun)
  renderer.shadowMap.enabled = true
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 0.1, far: 58 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0007
  const white = new T.MeshLambertMaterial({ color: 0xfff4dd }),
    dark = new T.MeshLambertMaterial({ color: 0x162636 })
  const metal = new T.MeshLambertMaterial({ color: 0x465871 }),
    yellow = new T.MeshLambertMaterial({ color: 0xff9e20 })
  const concrete = new T.TextureLoader().load('/concrete.png')
  concrete.colorSpace = T.SRGBColorSpace
  concrete.anisotropy = 8
  const top = new T.MeshLambertMaterial({ map: concrete })
  const warnPlane = new T.PlaneGeometry(3.94, 3.94)
  const warning = paint('warn'),
    stripe = paint('stripe')
  const cube = new T.BoxGeometry()
  function box(
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: T.Material | T.Material[],
  ) {
    const m = new T.Mesh(cube, material)
    m.scale.set(w, h, d)
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }
  function disk(parent: T.Object3D, r: number, y: number, mat: T.Material) {
    const m = new T.Mesh(new T.CylinderGeometry(r, r, 0.06, 44), mat)
    m.position.y = y
    parent.add(m)
    return m
  }
  const fan = new T.Group(),
    pad = new T.Group(),
    wind = new T.Group()
  const blocks = tiles.map(({ x, z, at }) => {
    const group = new T.Group()
    scene.add(group)
    group.position.set(x, 0, z)
    const plane = new T.PlaneGeometry(3.94, 3.94)
    const uv = plane.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 2 + x / 4) / 5, (uv.getY(i) + 2 - z / 4) / 5)
    const surface = new T.Mesh(plane, top)
    surface.receiveShadow = true
    surface.rotation.x = -Math.PI / 2
    group.add(surface)
    box(group, 0, -0.38, 0, 3.98, 0.74, 3.98, metal)
    box(group, 0, -0.94, 0, 3.71, 0.42, 3.71, dark)
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2,
        nx = Math.round(Math.sin(angle)),
        nz = Math.round(Math.cos(angle))
      const next = tiles.find((a) => a.x === x + nx * 4 && a.z === z + nz * 4)
      if (!next || next.at < at) {
        const obj = box(group, 1.815 * nx, 0.013, 1.815 * nz, 3.96, 0.023, 0.34, stripe)
        obj.rotation.y = angle
        obj.userData.edge = next?.at || 0
      }
    }
    if (z === 0 && x === -4) {
      group.add(pad)
      disk(pad, 1.47, 0.04, dark)
      disk(pad, 1.37, 0.1, yellow)
      disk(pad, 1.16, 0.14, dark)
      for (const i of [-1, 1])
        for (const j of [-1, 1])
          box(pad, 0.25 * i, 0.184, 0.28 * j, 0.68, 0.02, 0.135, white).rotation.y = -i * 0.57
    }
    if (z === 0 && x === 4) {
      disk(group, 1.5, 0.04, metal)
      disk(group, 1.33, 0.08, dark)
      group.add(fan, wind)
      for (let i = 0; i < 4; i++)
        box(fan, 0, 0.125, 0, 2.48, 0.035, 0.32, metal).rotation.y = (i * Math.PI) / 4
      for (let i = -4; i <= 4; i++)
        box(group, i * 0.28, 0.17, 0, 0.055, 0.07, Math.sqrt(1.72 - i * i * 0.0784) * 2, white)
      disk(group, 0.27, 0.21, yellow)
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * i) / 3
        box(wind, Math.sin(a), 0, Math.cos(a), 0.06, 1, 0.06, white)
      }
    }
    return { group, surface, plane, at, x, z }
  })
  const actors = [0, 1, 2, 3].map((id) => runner(scene, id))
  let zoom = 1,
    shake = 0,
    lastRound = 0
  function draw(s: State, id: number, delta: number, clock: number, reduce: boolean) {
    const t = s.time,
      reset = s.round !== lastRound
    if (reset) {
      zoom = 1
      lastRound = s.round
    }
    const scale = t >= 85 ? 0.43 : t >= 75 ? 0.56 : t >= 45 ? 0.68 : 1
    zoom += (scale - zoom) * (reduce ? 1 : 1 - Math.exp(-delta * 2.4))
    const distance = 36.9 * zoom * Math.max(1, 1.48 / camera.aspect)
    shake = Math.max(0, shake - delta * 2)
    camera.position.set(
      reduce ? 0 : Math.sin(clock * 103) * shake * shake * 0.22,
      distance * 0.752,
      distance * 0.659 + 1.48 * zoom,
    )
    camera.lookAt(0, 0, 1.48 * zoom)
    camera.updateMatrixWorld()
    for (const { group, surface, plane, at, x, z } of blocks) {
      const age = t - at
      group.visible = age < 1.4
      if (!group.visible) continue
      const warn = age >= -2 && age < 0
      surface.material = warn ? warning : top
      surface.geometry = warn ? warnPlane : plane
      group.position.y = age > 0 ? -18 * age * age : warn && !reduce ? 0.035 * Math.sin(clock * 43) : 0
      group.rotation.z = age > 0 ? age * 0.65 * Math.sign(x || z) : 0
      for (const child of group.children)
        if (child.userData.edge !== undefined) child.visible = child.userData.edge <= t
    }
    warning.emissive.setRGB(0.23 + 0.14 * Math.sin(clock * 11), 0.025, 0)
    fan.rotation.y = clock * (t < 55 ? 4 : 0)
    pad.scale.y = t >= 75 ? 0.1 : 1
    wind.visible = t < 55 && (t % 8 > 7 || (t >= 8 && t % 8 < 0.55))
    wind.position.y = 0.7 + ((clock * 3) % 1.3)
    const me = s.players.find((p) => p.id === id)!
    const aim = me && me.alive && t > 2 ? target(s, me) : null
    for (let i = 0; i < 4; i++) {
      const p = s.players.find((q) => q.id === i)
      if (!p) actors[i].show(false)
      else actors[i].update(p, p === me, p === aim, camera, delta, clock, floor(p.x, p.z, t), reset)
    }
    // Separate nearby labels, giving the local player's marker priority.
    const taken: { x: number; y: number; w: number }[] = []
    for (const slot of [id, ...actors.map((_, i) => i).filter((i) => i !== id)]) {
      const tag = actors[slot].tag
      if (tag.hidden) continue
      const width = (tag.textContent?.length ?? 0) * 7 + 18
      const x = (parseFloat(tag.style.left) * innerWidth) / 100
      let y = (parseFloat(tag.style.top) * innerHeight) / 100
      for (let pass = 0; pass < 4; pass++) {
        const other = taken.find((b) => Math.abs(b.x - x) < (width + b.w) / 2 && Math.abs(b.y - y) < 26)
        if (!other) break
        y = other.y - 27
      }
      taken.push({ x, y, w: width })
      tag.style.top = y + 'px'
    }
    renderer.render(scene, camera)
  }
  return {
    draw,
    impact: () => {
      shake = 0.76
    },
    renderer,
  }
}
