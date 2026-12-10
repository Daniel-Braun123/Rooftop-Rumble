import * as T from 'three'
import { colors, type Player } from '../game/arena.ts'

const dark = '#142237',
  black = '#080e1a',
  white = '#fff7df'
const cloth = ['#02bdb8', '#ff5515', '#fff6d8', '#9f48ed']
const geo = {
  block: new T.BoxGeometry(),
  ball: new T.SphereGeometry(0.5, 12, 9),
  tube: new T.CylinderGeometry(0.5, 0.42, 1, 9),
}
const mats = new Map<string, T.Material>()
function part(
  parent: T.Object3D,
  shape: keyof typeof geo,
  color: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  if (!mats.has(color))
    mats.set(
      color,
      new T.MeshStandardMaterial({ color, roughness: color === black ? 0.28 : 0.86, flatShading: true }),
    )
  const m = new T.Mesh(geo[shape], mats.get(color)!)
  m.castShadow = true
  m.scale.set(w, h, d)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
function pivot(parent: T.Object3D, x: number, y: number, z = 0) {
  const o = new T.Group()
  o.position.set(x, y, z)
  parent.add(o)
  return o
}
export function runner(scene: T.Scene, id: number) {
  const root = pivot(scene, 0, 0),
    hips = pivot(root, 0, 1.02),
    body = pivot(hips, 0, 0)
  const jacket = cloth[id],
    sleeve = id === 3 ? dark : jacket
  root.scale.setScalar(1.14)
  part(body, 'tube', jacket, 0, 0.32, 0, 0.65, 0.62, 0.42)
  part(body, 'ball', jacket, 0, 0.13, 0, 0.57, 0.32, 0.45)
  part(body, 'tube', black, 0, 0.035, 0, 0.5, 0.09, 0.39)
  part(body, 'block', dark, 0, 0.35, 0.205, 0.03, 0.55, 0.025)
  part(body, 'ball', id === 2 ? white : dark, 0, 0.61, -0.12, 0.62, 0.27, 0.48)
  part(body, 'ball', jacket, 0, 0.58, -0.13, 0.64, 0.23, 0.49)
  const head = pivot(body, 0, 0.81, 0.05)
  part(head, 'ball', black, 0, 0.02, 0, 0.49, 0.49, 0.51)
  part(head, 'ball', '#263c55', 0, 0.045, 0.095, 0.46, 0.24, 0.41)
  part(head, 'ball', '#060914', 0, 0.033, 0.107, 0.465, 0.205, 0.405)
  part(head, 'block', '#ff9956', 0, 0.076, 0.307, 0.235, 0.02, 0.012)
  part(head, 'ball', dark, 0, -0.095, 0.12, 0.39, 0.18, 0.33)
  part(head, 'block', jacket, 0, 0.26, 0, 0.065, 0.018, 0.13)
  const limbs = [-1, 1].map((side) => {
    const leg = pivot(hips, side * 0.146, 0)
    part(leg, 'tube', dark, 0, -0.25, 0, 0.27, 0.52, 0.32)
    part(leg, 'block', '#223048', side * 0.102, -0.29, 0, 0.108, 0.2, 0.25)
    const shin = pivot(leg, 0, -0.48)
    part(shin, 'tube', black, 0, -0.21, 0, 0.215, 0.46, 0.24)
    part(shin, 'block', white, 0, -0.44, 0.075, 0.225, 0.135, 0.41)
    part(shin, 'block', dark, 0, -0.375, 0.085, 0.184, 0.048, 0.16)
    const arm = pivot(body, side * 0.325, 0.54, 0)
    part(arm, 'ball', sleeve, 0, -0.035, 0, 0.263, 0.27, 0.29)
    part(arm, 'tube', sleeve, 0, -0.183, 0, 0.245, 0.35, 0.26)
    part(arm, 'tube', id === 2 ? dark : white, 0, -0.195, 0, 0.249, 0.075, 0.266).rotation.z =
      side * (id === 0 ? 0.38 : 0)
    if (id === 1) part(arm, 'tube', white, 0, -0.29, 0, 0.24, 0.044, 0.245)
    const elbow = pivot(arm, 0, -0.347)
    part(elbow, 'tube', sleeve, 0, -0.14, 0, 0.207, 0.33, 0.2)
    part(elbow, 'ball', black, 0, -0.355, 0, 0.17, 0.226, 0.195)
    return { leg, shin, arm, elbow, side, vel: 0 }
  })
  const ring = new T.Mesh(
    new T.RingGeometry(0.66, 0.73, 48),
    new T.MeshBasicMaterial({ color: colors[id], side: T.DoubleSide }),
  )
  ring.rotation.x = -Math.PI / 2
  scene.add(ring)
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.53, 22),
    new T.MeshBasicMaterial({ color: 0x041023, opacity: 0.45, transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  scene.add(shadow)
  const tag = document.createElement('div')
  tag.className = 'tag'
  tag.style.setProperty('--skin', colors[id])
  document.querySelector('#world')!.append(tag)
  const pos = new T.Vector3()
  let phase = 0
  function show(on: boolean) {
    root.visible = shadow.visible = ring.visible = on
    tag.hidden = !on
  }
  function update(
    p: Player,
    me: boolean,
    canGrab: boolean,
    cam: T.Camera,
    delta: number,
    clock: number,
    floor: boolean,
    instant: boolean,
  ) {
    show(p.alive)
    if (!p.alive) return
    const speed = Math.min(1, Math.hypot(p.vx, p.vz) / 6),
      walk = p.y === 0 ? speed : 0
    phase += delta * (4 + walk * 10)
    const catching = p.hang > 0 || p.climb > 0,
      falling = p.y < -0.2 && !catching
    const impact = Math.max(0, p.stun) / 0.46
    const extend = p.holding >= 0 || (p.flash > 0 && ['throw', 'push'].includes(p.action))
    const a = instant ? 1 : 1 - Math.exp(-delta * 23)
    pos.set(p.x, p.y, p.z)
    if (root.position.distanceTo(pos) > 2.5) root.position.copy(pos)
    else root.position.lerp(pos, a)
    const angle = Math.atan2(p.dx, p.dz) - root.rotation.y
    root.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * a
    hips.position.y =
      1.02 + walk * 0.056 * Math.sin(phase * 2) + 0.017 * Math.sin(clock * 3 + id) - 0.28 * impact
    hips.rotation.x = T.MathUtils.lerp(
      hips.rotation.x,
      falling ? 1.8 : impact ? -1.28 * impact : 0.12 * walk,
      a,
    )
    body.rotation.z = 0.08 * Math.sin(phase) * walk + (p.held >= 0 ? 0.4 : 0)
    body.rotation.x = 0.1 + walk * 0.19
    head.rotation.x = -0.18
    for (const l of limbs) {
      const wave = Math.sin(phase) * l.side
      l.leg.rotation.x =
        walk * (wave * 0.71 - 0.22) + (p.y > 0 || catching ? l.side * 0.41 - 0.34 : 0) - impact * 0.9
      l.shin.rotation.x = 0.12 + Math.max(0, -wave) * walk * 0.86 + (p.y !== 0 ? 0.55 : 0)
      const aim = catching
        ? -2.86
        : extend
          ? -1.5
          : falling || impact
            ? -2 + wave
            : walk * (-wave * 0.86 + 0.25) - 0.13
      l.vel += ((aim - l.arm.rotation.x) * 300 - 24 * l.vel) * Math.min(delta, 0.04)
      l.arm.rotation.x += l.vel * Math.min(delta, 0.04)
      l.elbow.rotation.x = extend || catching ? -0.12 : -0.4 - walk * 0.85
      l.arm.rotation.z = l.side * (0.19 + (p.y > 0 && !catching ? 0.85 : 0) + impact * 0.9)
    }
    ring.visible = floor && (me || canGrab)
    shadow.visible = floor
    ring.position.set(root.position.x, 0.045, root.position.z)
    shadow.position.copy(ring.position)
    shadow.position.y = 0.034
    ring.material.color.set(me ? '#ffffff' : '#ffbc43')
    pos.copy(root.position)
    pos.y += 2.48
    pos.project(cam)
    tag.style.left = (pos.x + 1) * 50 + '%'
    tag.style.top = (1 - pos.y) * 50 + '%'
    tag.classList.toggle('mine', me)
    const name = me ? 'DU' : p.name
    const label =
      p.hang > 0 || p.held >= 0 || p.holding >= 0
        ? name + '<progress max="1" value="' + (p.hang > 0 ? p.hang / 2 : 1 - p.grip / 1.5) + '"></progress>'
        : name
    if (tag.dataset.content !== label) {
      tag.innerHTML = label
      tag.dataset.content = label
    }
  }
  return { show, update, tag }
}
