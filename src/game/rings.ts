import * as T from 'three'
import { groundHeight, pulseAt } from './rounds'
import { colors, slamRadius, type State } from './arena'

// A pool of telegraphs. Positions are snapped to the simulation event, not to the camera.
export function rings(scene: T.Object3D) {
  function band(color: string, width: number) {
    const mesh = new T.Mesh(
      new T.RingGeometry(1 - width, 1, 72),
      new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: T.DoubleSide }),
    )
    mesh.rotation.x = -Math.PI / 2
    mesh.visible = false
    scene.add(mesh)
    return mesh
  }
  const front = band('#ff6419', 0.065),
    highlight = band('#fffad5', 0.017)
  const slots = colors.map((c) => ({
    ripple: band(c, 0.09),
    edge: band('#fffced', 0.035),
    shield: band('#43ffda', 0.15),
    trail: band(c, 0.22),
    arc: new T.Mesh(
      new T.RingGeometry(0.93, 1, 24, 1, 0, 1.8),
      new T.MeshBasicMaterial({ color: '#fff8b6', transparent: true, side: T.DoubleSide, depthWrite: false }),
    ),
    skid: new T.Mesh(
      new T.PlaneGeometry(0.145, 1),
      new T.MeshBasicMaterial({ color: '#e4ffff', transparent: true, depthWrite: false }),
    ),
    start: -2,
    x: 0,
    y: 0,
    z: 0,
  }))
  for (const slot of slots) scene.add(slot.arc, slot.skid)
  let time = 0
  return (s: State, t: number, reduce: boolean, reset: boolean) => {
    const pulse = pulseAt(s.round, t, s.mapId)
    front.visible = highlight.visible = !!pulse
    if (pulse) {
      const r = pulse.age < 0 ? 1.5 + pulse.age * 0.78 : pulse.radius + 0.25
      front.scale.setScalar(r)
      highlight.scale.setScalar(r * 1.005)
      front.position.y = 0.35
      highlight.position.y = 0.36
      front.material.opacity = pulse.age < 0 ? 0.6 : 0.93
      highlight.material.opacity = 1
    }
    for (const [id, v] of slots.entries()) {
      if (reset) v.start = -2
      const p = s.players.find((q) => q.id === id)
      v.shield.visible = v.trail.visible = v.ripple.visible = v.edge.visible = false
      v.arc.visible = v.skid.visible = false
      if (!p?.alive) continue
      if (p.flash > 0 && ['throw', 'power'].includes(p.action) && !reduce) {
        const age = 1 - p.flash / 0.27
        v.arc.visible = true
        v.arc.position.set(p.x, p.y + 1.43, p.z)
        v.arc.scale.setScalar(1 + age * 0.64)
        v.arc.rotation.set(-1.28, Math.atan2(p.dx, p.dz), age * 1.7 - 3.13, 'YXZ')
        v.arc.material.opacity = (1 - age) * 0.72
      }
      const speed = Math.hypot(p.vx, p.vz)
      if (!reduce && s.mapId === 'baustellendach' && (s.round - 1) % 4 === 2 && speed > 1 && p.y === 0) {
        const len = Math.min(1.7, speed * 0.3)
        v.skid.visible = true
        v.skid.scale.y = len
        v.skid.rotation.set(-Math.PI / 2, Math.atan2(p.vx, p.vz), 0, 'YXZ')
        v.skid.position.set(p.x - (p.vx * len) / (speed * 2), 0.04, p.z - (p.vz * len) / (speed * 2))
        v.skid.material.opacity = 0.52
      }
      if (p.action === 'slam' && p.flash > 0 && (v.start < 0 || time < v.start || t - v.start > 0.5)) {
        v.start = t
        v.x = p.x
        v.y = p.y
        v.z = p.z
      }
      if (p.slam || t - v.start < 0.38) {
        const age = Math.max(0, (t - v.start) / 0.38)
        const r = p.slam || reduce ? slamRadius : slamRadius * (1 - (1 - age) ** 3)
        for (const mesh of [v.ripple, v.edge]) {
          mesh.visible = true
          const ground = p.slam ? groundHeight(s.mapId, s.round, p.x, p.z, t, p.y + 0.008) : v.y
          mesh.position.set(p.slam ? p.x : v.x, (ground ?? 0) + 0.32, p.slam ? p.z : v.z)
          mesh.scale.setScalar(r)
          mesh.material.opacity = p.slam ? 0.4 : 1 - age * age
        }
      }
      if (p.parry > 0 || (p.action === 'counter' && p.flash > 0)) {
        v.shield.visible = true
        v.shield.position.set(p.x, p.y + 0.43, p.z)
        v.shield.scale.setScalar(p.parry > 0 ? 1.05 : 1.3)
      }
      if (p.dash > 0 && !reduce) {
        v.trail.visible = true
        v.trail.position.set(p.x - p.dx * 0.72, p.y + 0.35, p.z - p.dz * 0.72)
        v.trail.rotation.z = Math.atan2(p.dx, p.dz)
        v.trail.scale.set(0.46, 1.27, 1)
        v.trail.material.opacity = 0.75
      }
    }
    time = t
  }
}
