import * as T from 'three'
import { colors, escapeEnd, escapeStart, floor, heavyReady, throwReady, type Player } from '../game/arena'
import { ragdoll } from './ragdoll'
import { mode } from '../game/rounds'
import { crew } from './crew'

const clamp = T.MathUtils.clamp
const stance = [
  { lean: 0.28, width: 0.11, guard: 0.22, rhythm: 1.04, crouch: 0.34, stagger: 0.22, twist: -0.16 },
  { lean: 0.1, width: 0.24, guard: 0.11, rhythm: 0.93, crouch: 0.1, stagger: 0.09, twist: 0.12 },
  { lean: 0.18, width: 0.14, guard: 0.82, rhythm: 0.98, crouch: 0.22, stagger: 0.28, twist: -0.35 },
  { lean: 0.09, width: 0.12, guard: 0.36, rhythm: 1.08, crouch: 0.13, stagger: -0.32, twist: 0.43 },
]

export function runner(scene: T.Scene, id: number) {
  const model = crew(scene, id),
    doll = ragdoll(model)
  const { root, hips, body, head, limbs } = model,
    style = stance[id]
  const ring = new T.Mesh(
    new T.RingGeometry(0.64, 0.695, 48),
    new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }),
  )
  const arrow = new T.Mesh(new T.CircleGeometry(0.17, 3), ring.material)
  arrow.position.set(0, 0.84, 0)
  ring.add(arrow)
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.5, 28),
    new T.MeshBasicMaterial({ color: 0x101c25, transparent: true, opacity: 0.27, depthWrite: false }),
  )
  const landing = new T.Mesh(
    new T.RingGeometry(0.39, 0.46, 32, 1, 0, Math.PI * 1.65),
    new T.MeshBasicMaterial({ color: 0xa7fbef, transparent: true, opacity: 0.89, depthWrite: false }),
  )
  ring.rotation.x = shadow.rotation.x = landing.rotation.x = -Math.PI / 2
  scene.add(ring, shadow, landing)
  const tag = document.createElement('div'),
    label = document.createElement('span'),
    cue = document.createElement('small'),
    meter = document.createElement('progress')
  tag.className = 'tag'
  tag.style.setProperty('--skin', colors[id])
  meter.max = 1
  tag.append(label, cue, meter)
  document.querySelector('#world')!.append(tag)
  let phase = id,
    lastSpeed = 0,
    lastVy = 0,
    wasAir = false,
    compression = 0,
    brake = 0,
    previousYaw = 0,
    bank = 0
  const point = new T.Vector3()
  function show(on: boolean) {
    root.visible = ring.visible = shadow.visible = on
    landing.visible = false
    tag.hidden = !on
  }
  function update(
    p: Player,
    me: boolean,
    aim: boolean,
    cam: T.Camera,
    delta: number,
    clock: number,
    t: number,
    round: number,
    instant: boolean,
    bindings: Record<string, string>,
    reduce: boolean,
    rescuing: boolean,
  ) {
    doll.restore()
    const gravity = mode(round).gravity
    const reappear = !root.visible || instant
    show(p.alive)
    if (!p.alive) return
    const blend = reappear ? 1 : 1 - Math.exp(-delta * 24)
    const pose = reappear ? 1 : 1 - Math.exp(-delta * 19)
    const catching = p.hang > 0 || p.climb > 0
    const hang = p.hang > 0 ? 1 : clamp(p.climb / 0.45, 0, 1)
    const airborne = Math.abs(p.y) > 0.025 || Math.abs(p.vy) > 0.6
    const grounded = !airborne && !catching && p.held < 0
    const speed = clamp(Math.hypot(p.vx, p.vz) / 6.5, 0, 1)
    const walk = grounded && p.stun <= 0 ? speed : 0
    if (reappear) {
      compression = brake = bank = 0
      wasAir = false
      lastSpeed = speed
      previousYaw = Math.atan2(p.dx, p.dz)
    }
    if (wasAir && grounded) compression = Math.min(1, Math.max(0.32, -lastVy / 11))
    brake = Math.max(brake * Math.exp(-delta * 11), grounded ? clamp((lastSpeed - speed) * 2.8, 0, 1) : 0)
    compression *= Math.exp(-delta * 8.6)
    lastVy = p.vy
    wasAir = airborne
    lastSpeed = speed
    phase += delta * (3 + walk * 12.7) * style.rhythm
    const stride = Math.sin(phase),
      breath = Math.sin(clock * 2.7 + id)
    const yaw = Math.atan2(p.dx, p.dz),
      turn = Math.atan2(Math.sin(yaw - previousYaw), Math.cos(yaw - previousYaw))
    previousYaw = yaw
    bank = clamp(bank * Math.exp(-delta * 8) + turn * speed * 0.27, -0.32, 0.32)
    point.set(p.x, p.y - 1.28 * hang, p.z)
    if (reappear || root.position.distanceToSquared(point) > 8) root.position.copy(point)
    else root.position.lerp(point, blend)
    root.rotation.y += Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y)) * blend
    const hit = clamp(p.stun / 0.46, 0, 1),
      fall = p.y < -0.12 && !catching
    const swing = clamp(1 - p.flash / 0.27, 0, 1)
    const attack =
      ['power', 'throw', 'combo', 'counter', 'push'].includes(p.action) && p.flash > 0
        ? Math.sin(Math.PI * Math.pow(swing, 0.62))
        : 0
    const reach = p.holding >= 0 ? 1 : 0,
      struggle = p.held >= 0 && !catching ? 1 : 0
    const coil = reach && !rescuing ? Math.min(1, p.grip / throwReady) : 0
    const releaseTurn = p.action === 'power' ? 1.25 : p.action === 'throw' ? 0.74 : 0.34
    const straighten = p.action === 'save' && !airborne && speed < 0.08 ? Math.sin(swing * Math.PI) : 0
    const spring = p.action === 'spring' && p.y > 0,
      tuck = clamp(p.vy / 9, 0, 1)
    const idle = grounded && !reach && !hit ? (1 - walk) * (1 - attack) : 0
    const weight = compression + brake * 0.45 + style.crouch * idle
    hips.position.y =
      0.935 - 0.17 * weight - 0.055 * walk * Math.abs(stride) - 0.12 * hit - 0.09 * reach + 0.008 * breath
    hips.rotation.x = T.MathUtils.lerp(
      hips.rotation.x,
      fall ? 1.32 + Math.min(0.9, -p.y * 0.18) : -0.66 * hit + 0.12 * walk - 0.1 * hang,
      pose,
    )
    hips.rotation.z = T.MathUtils.lerp(
      hips.rotation.z,
      fall ? 0.48 * Math.sin(clock * 5 + id) : bank + 0.045 * stride * walk + 0.2 * struggle,
      pose,
    )
    body.rotation.x = T.MathUtils.lerp(
      body.rotation.x,
      style.lean +
        0.15 * walk +
        0.34 * compression -
        0.25 * brake +
        0.23 * attack -
        0.24 * hang +
        (rescuing ? 0.32 : 0),
      pose,
    )
    body.rotation.y = T.MathUtils.lerp(
      body.rotation.y,
      style.twist * idle +
        0.15 * stride * walk +
        coil * 0.25 -
        releaseTurn * attack +
        0.17 * struggle * Math.sin(clock * 13),
      pose,
    )
    head.rotation.x = -body.rotation.x * 0.63 - 0.12 * hang
    head.rotation.y = -body.rotation.y * 0.7
    for (const l of limbs) {
      const side = l.side,
        wave = side * stride
      let thigh = -0.13 + side * style.stagger * idle + wave * 0.88 * walk - weight * 0.76,
        knee = 0.2 + Math.max(0, -wave) * walk * 0.97 + weight * 1.18
      let upper = -0.23 - wave * 0.81 * walk,
        fore = -0.48 - style.guard - 0.32 * walk,
        spread = side * (style.width + 0.07 * walk)
      upper += idle * (side * style.stagger - (id === 2 ? 0.84 : 0.04))
      fore -= idle * (id === 2 ? 0.44 : id === 3 && side === 1 ? 0.9 : 0.08)
      if (airborne) {
        thigh = side * (0.35 + 0.32 * tuck) - 0.23 - 0.34 * tuck
        knee = 0.44 + (0.38 + 0.55 * tuck) * (side > 0 ? 1 : 0.54)
        upper = -0.45 - side * 0.45 - 0.33 * tuck
        spread = side * (0.44 + (spring ? 0.43 : 0.15) + 0.15 * tuck)
      }
      if (reach || attack) {
        upper = reach ? -1.38 + side * (0.11 + 0.18 * coil) : -0.18 - 1.63 * attack
        fore = reach ? -0.44 - 0.33 * coil : -0.7 + 0.61 * attack
        spread = side * (0.17 + 0.12 * attack)
        thigh += side * 0.22 * coil - 0.17 * attack
      }
      if (straighten && side === 1) {
        upper -= 0.53 * straighten
        fore -= 0.95 * straighten
      }
      if (struggle || fall || hit) {
        const flail = Math.sin(clock * 8 + side * 1.7 + id)
        thigh = -0.42 + side * 0.44 + flail * 0.34
        knee = 0.61 + side * 0.27
        upper = -1.1 + side * 0.7 + flail * 0.58
        fore = -0.62 + 0.31 * flail
        spread = side * (0.7 + 0.31 * flail)
      }
      if (catching) {
        upper = -1.25 - 1.64 * hang
        fore = -0.26 - 0.85 * (1 - hang)
        spread = side * 0.09
        thigh = -0.42 + 0.2 * side - 0.89 * (1 - hang)
        knee = 0.65 + 0.26 * side + 0.29 * (1 - hang)
      }
      if (grounded && !hit) {
        // Solve thigh and shin toward the sole. The supporting foot stays on the
        // slab while the other clears it, including during braking and a throw.
        const forward = -wave * 0.33 * walk + side * (style.stagger * idle + 0.12 * coil) + 0.1 * attack
        const lift = 0.21 * walk * Math.max(0, -side * Math.cos(phase)) ** 1.5
        const down = hips.position.y - 0.104 - lift
        const upperLeg = 0.475,
          lowerLeg = 0.382
        const length = clamp(Math.hypot(down, forward), 0.25, upperLeg + lowerLeg - 0.003)
        const hipAngle = Math.acos(
          clamp((upperLeg ** 2 + length ** 2 - lowerLeg ** 2) / (2 * upperLeg * length), -1, 1),
        )
        thigh = Math.atan2(-forward, down) - hipAngle - hips.rotation.x
        knee =
          Math.PI -
          Math.acos(clamp((upperLeg ** 2 + lowerLeg ** 2 - length ** 2) / (2 * upperLeg * lowerLeg), -1, 1))
      }
      l.leg.rotation.x = T.MathUtils.lerp(l.leg.rotation.x, thigh, pose)
      l.leg.rotation.z = side * style.width * 0.39
      l.shin.rotation.x = T.MathUtils.lerp(l.shin.rotation.x, knee, pose)
      l.shoe.rotation.x = grounded ? -(l.leg.rotation.x + l.shin.rotation.x + hips.rotation.x) : 0.16
      l.arm.rotation.x = T.MathUtils.lerp(l.arm.rotation.x, upper, pose)
      l.arm.rotation.z = T.MathUtils.lerp(l.arm.rotation.z, spread, pose)
      l.elbow.rotation.x = T.MathUtils.lerp(l.elbow.rotation.x, fore, 1 - Math.exp(-delta * 15))
    }
    if (p.dash > 0 || p.parry > 0 || p.slam) {
      const brace = p.parry > 0
      hips.position.y -= brace ? 0.18 : 0.24
      body.rotation.x = brace ? 0.23 : p.slam ? 0.83 : 1.02
      for (const l of limbs) {
        l.arm.rotation.x = brace ? -1.2 : p.slam ? -2.75 : 0.7
        l.elbow.rotation.x = brace ? -1.46 : -0.45
        l.leg.rotation.x = p.slam ? -0.65 : l.side * 0.86 - 0.53
        l.shin.rotation.x = p.slam ? 1.5 : 0.86
      }
    }
    doll.solve(p, round, t, delta, reappear)
    const beneath = floor(root.position.x, root.position.z, t, round) && p.y >= -0.06
    ring.visible = beneath && (me || aim)
    ring.rotation.z = Math.PI + yaw
    ring.position.set(root.position.x, 0.057, root.position.z)
    ring.material.color.set(me ? '#ffffff' : '#ffb545')
    arrow.visible = me
    shadow.position.set(root.position.x, 0.037, root.position.z)
    shadow.visible = beneath
    shadow.scale.setScalar(1 + Math.max(0, p.y) * 0.1)
    shadow.material.opacity = 0.32 / (1 + Math.max(0, p.y) * 0.55)
    if (me && p.y > 0.25 && p.held < 0) {
      const flight = (p.vy + Math.sqrt(p.vy * p.vy + 2 * gravity * p.y)) / gravity
      const x = p.x + p.vx * flight,
        z = p.z + p.vz * flight
      landing.visible = floor(x, z, t + flight, round)
      landing.position.set(x, 0.22, z)
      landing.rotation.z = reduce ? 0 : clock * 1.5
    }
    point.copy(root.position)
    point.y += catching ? 2.82 : 2.55
    point.project(cam)
    tag.style.left = (point.x + 1) * 50 + '%'
    tag.style.top = (1 - point.y) * 50 + '%'
    tag.classList.toggle('mine', me)
    const name = me ? 'DU' : p.name
    if (label.textContent !== name) label.textContent = name
    let hint = '',
      progress = -1,
      ready = false
    if (p.hang > 0) {
      progress = p.hang / 2
      if (me) hint = bindings.jump + ' ↑'
    } else if (p.held >= 0) {
      progress = p.grip / 1.5
      ready = !p.tried && p.grip >= escapeStart && p.grip <= escapeEnd
      if (me) hint = ready ? bindings.jump + ' · Befreien' : p.grip < escapeStart ? 'Bereitmachen' : 'Gepackt'
    } else if (reach) {
      progress = rescuing ? p.pull / 0.7 : p.grip / heavyReady
      ready = !rescuing && p.grip >= throwReady
      if (me)
        hint = rescuing
          ? 'Zurückziehen'
          : p.grip >= heavyReady
            ? bindings.push + ' · Kraftwurf'
            : ready
              ? bindings.push + ' · Wurf'
              : 'Ausholen'
    } else if (p.parry > 0) {
      hint = 'Parade'
      ready = true
    } else if (p.slam) {
      hint = 'Aufprall'
    } else if (p.flash > 0 && ['counter', 'combo', 'power', 'free', 'save', 'slam'].includes(p.action)) {
      hint = (
        {
          counter: 'Konter!',
          combo: 'Doppelt!',
          power: 'Kraftwurf!',
          free: 'Befreit!',
          save: 'Gerettet!',
          slam: 'Aufprall!',
        } as Record<string, string>
      )[p.action]
      ready = true
    } else if (aim) hint = bindings.grab + ' · Griff'
    cue.hidden = !hint
    if (cue.textContent !== hint) cue.textContent = hint
    meter.hidden = progress < 0
    if (progress >= 0) meter.value = clamp(progress, 0, 1)
    tag.classList.toggle('ready', ready)
  }
  return { show, update, tag, doll }
}
