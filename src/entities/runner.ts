import * as T from 'three'
import { timing, colors, gripSteps, canEscape, edgeHand, type Player } from '../game/arena'
import { ragdoll } from './ragdoll'
import { groundHeight, isGrounded, rulesFor } from '../game/rounds'
import { inside, newMaps, surfaceHeight, type MapId } from '../game/maps'
import { crew } from './crew'
import { armSolver, legSolver, stepForward, stepLift } from './gait'

const { clamp, lerp, smoothstep } = T.MathUtils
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
    style = stance[id],
    plant = legSolver(model),
    touch = armSolver(model),
    stepLength = 0.92 / style.rhythm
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
  let phase = 0,
    walk = 0,
    brace = 0,
    dash = 0,
    dive = 0,
    support = 0,
    lastSpeed = 0,
    lastVy = 0,
    wasAir = false,
    compression = 0,
    brake = 0,
    previousYaw = 0,
    hoodLag = 0,
    landingAge = 1,
    landingForce = 0,
    bank = 0
  const point = new T.Vector3()
  const flat = new T.Vector3(0, 0, 1),
    normal = new T.Vector3(),
    slope = new T.Quaternion(),
    spin = new T.Quaternion()
  function align(mesh: T.Mesh, x: number, z: number, y: number, angle: number, map: MapId) {
    const tile =
      map === 'baustellendach'
        ? undefined
        : newMaps[map].surfaces.find(
            (v) => (v.slopeX || v.slopeZ) && inside(v, x, z) && Math.abs(surfaceHeight(v, x, z) - y) < 0.12,
          )
    normal.set(-(tile?.slopeX ?? 0), 1, -(tile?.slopeZ ?? 0)).normalize()
    slope.setFromUnitVectors(flat, normal)
    mesh.quaternion.copy(slope).multiply(spin.setFromAxisAngle(flat, angle))
  }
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
    elapsed: number,
    mapId: MapId,
    held?: Player,
    poseName = '',
    intent?: { x: number; z: number; pulse: number; action: string },
  ) {
    doll.restore()
    const gravity = rulesFor(mapId, round).gravity
    const reappear = !root.visible || instant
    show(p.alive)
    if (!p.alive) return
    const blend = reappear ? 1 : 1 - Math.exp(-delta * 24)
    const pose = reappear ? 1 : 1 - Math.exp(-delta * 19)
    const accent = reappear ? 1 : 1 - Math.exp(-delta * 42)
    const catching = p.hang > 0 || p.climb > 0
    const hang = p.hang > 0 ? 1 : clamp(p.climb / timing.climb, 0, 1)
    const vault = p.climb > 0 ? Math.sin((1 - hang) * Math.PI) : 0
    const tension = rescuing ? smoothstep(p.pull, 0, timing.pull) : 0
    const slip = rescuing ? clamp((p.vx * p.dx + p.vz * p.dz) / 3, 0, 1) : 0
    const floorY = groundHeight(mapId, round, p.x, p.z, t, p.y + 0.008)
    const airborne = !isGrounded(mapId, round, p, t)
    const grounded = !airborne && !catching && p.held < 0
    const speed = clamp(Math.hypot(p.vx, p.vz) / 6.5, 0, 1)
    const yaw = Math.atan2(p.dx, p.dz)
    point.set(p.x, p.y - 0.93 * hang, p.z)
    const snap = reappear || root.position.distanceToSquared(point) > 8
    if (snap) {
      phase = 0.34 + (id % 2)
      compression = brake = bank = walk = 0
      hoodLag = landingForce = 0
      landingAge = 1
      wasAir = false
      lastSpeed = speed
      previousYaw = root.rotation.y = yaw
      root.position.copy(point)
    }
    const turn = Math.atan2(Math.sin(yaw - previousYaw), Math.cos(yaw - previousYaw))
    previousYaw = yaw
    // Only anticipate a pose. Never advance the root position or resolve contact here.
    const preview =
      grounded && !reduce && !p.dash && !p.parry && !p.slam && p.holding < 0 && p.stun <= 0 && intent
        ? intent.pulse
        : 0
    const windup = intent?.action === 'push' && p.cd <= 0 ? preview : 0
    const crouch = intent?.action === 'jump' ? preview : 0
    const direction =
      intent?.action === 'turn' && preview && (intent.x || intent.z) ? Math.atan2(intent.x, intent.z) : yaw
    const offsetYaw = Math.atan2(Math.sin(direction - yaw), Math.cos(direction - yaw))
    const facing = yaw + clamp(offsetYaw, -0.75, 0.75) * preview
    const pivot = Math.atan2(Math.sin(facing - root.rotation.y), Math.cos(facing - root.rotation.y))
    const committed =
      p.dash > 0 || (p.flash > 0 && ['power', 'throw', 'miss', 'push', 'combo'].includes(p.action))
    root.rotation.y += pivot * (committed || preview ? accent : blend)
    const moving = grounded && p.stun <= 0 && !p.dash && !p.parry
    const braking = grounded ? clamp((lastSpeed - speed) * 1.7 + Math.abs(turn) * lastSpeed * 0.28, 0, 1) : 0
    brake = Math.max(brake * Math.exp(-delta * 13), braking)
    bank = clamp(bank * Math.exp(-delta * 10) - Math.sin(turn) * speed * 0.23, -0.24, 0.24)
    landingAge += delta
    if (wasAir && grounded) {
      landingAge = 0
      landingForce = compression = clamp(-lastVy / 11, 0.32, 1)
    } else compression *= Math.exp(-delta * 11)
    lastVy = p.vy
    wasAir = airborne
    lastSpeed = speed

    // Advance the feet with the smoothed, visible displacement, including
    // the frames between server snapshots. Reverse the gait during a rescue.
    const dx = point.x - root.position.x,
      dz = point.z - root.position.z
    const travel = (Math.hypot(dx, dz) * blend) / root.scale.x
    root.position.lerp(point, blend)
    if (grounded)
      root.position.y = groundHeight(mapId, round, root.position.x, root.position.z, t, p.y + 0.35) ?? p.y
    else if (p.y > 0 && p.held < 0 && !catching)
      root.position.y = Math.max(floorY ?? -Infinity, p.y + elapsed * (p.vy - (gravity * elapsed) / 2))
    if (moving) {
      const sign = rescuing && dx * p.dx + dz * p.dz < 0 ? -1 : 1
      phase = (phase + (sign * travel) / stepLength + 2) % 2
    }
    const gait = moving ? smoothstep(speed, 0.025, 0.47) : 0
    walk = lerp(walk, gait, gait > walk ? blend : pose)
    const stride = Math.cos((phase + 0.16) * Math.PI)
    const load = Math.cos((phase - 0.34) * 2 * Math.PI)
    const breath = Math.sin(clock * 2.7 + id)
    const hit = clamp(p.stun / 0.46, 0, 1),
      fall = p.y < -0.12 && !catching
    // Interpolate the short action windows at display rate. Contact is
    // already resolved on the server, so lead with extension, then recover.
    const age = clamp(0.27 - p.flash + elapsed, 0, 0.27)
    const attack = ['power', 'throw', 'combo', 'counter', 'miss', 'push'].includes(p.action)
      ? (0.48 + 0.52 * smoothstep(age, 0, 0.05)) * (1 - smoothstep(age, 0.075, 0.27))
      : 0
    const impact = p.action === 'slam' ? 1 - smoothstep(age, 0.045, 0.25) : 0
    brace = lerp(brace, p.parry > 0 ? 1 : 0, p.parry ? accent : pose)
    dash = lerp(dash, p.dash > 0 ? 1 : 0, p.dash ? accent : pose)
    dive = lerp(dive, p.slam ? 1 : 0, accent)
    const reach = p.holding >= 0 ? 1 : 0,
      struggle = p.held >= 0 && !catching ? 1 : 0
    const coil = reach && !rescuing ? clamp(p.gripStep / gripSteps.power, 0, 1) : 0
    const releaseTurn = p.action === 'power' ? 1.08 : p.action === 'throw' ? 0.72 : 0.28
    const straighten = p.action === 'save' && !airborne && speed < 0.08 ? Math.sin((age / 0.27) * Math.PI) : 0
    const weightShift = grounded && p.action === 'save' ? 1 - smoothstep(age, 0.04, 0.27) : 0
    const spring = p.action === 'spring' && p.y > 0,
      tuck = clamp(p.vy / 9, 0, 1)
    const idle = grounded && !reach && !hit ? (1 - walk) * (1 - attack) * (1 - brace) * (1 - dash) : 0
    const heave = id === 1 && !reduce ? smoothstep(coil, 0.61, 1) * (1 - attack) : 0
    const sway =
      id === 3 && !reduce && grounded
        ? landingForce * Math.sin(landingAge * 18) * Math.exp(-landingAge * 6)
        : 0
    const weight =
      (rescuing ? 1.67 : 0) +
      0.83 * weightShift +
      style.crouch * idle +
      brake * (id === 0 && !reduce ? 1.12 : 0.44) +
      0.58 * heave +
      0.35 * reach +
      0.38 * coil +
      brace +
      1.1 * dash
    const settle = Math.max(compression, impact)
    const ramp =
      grounded &&
      mapId !== 'baustellendach' &&
      [
        [-0.3, 0],
        [0.3, 0],
        [0, 0.3],
        [0, -0.3],
      ].some(
        ([x, z]) =>
          Math.abs((groundHeight(mapId, round, p.x + x, p.z + z, t, p.y + 0.4) ?? p.y) - p.y) > 0.04,
      )
    const hipHeight =
      0.916 -
      (ramp ? 0.151 : 0) -
      0.155 * weight -
      (0.077 + 0.037 * load) * walk -
      0.12 * hit +
      0.008 * breath -
      0.13 * dive
    support = lerp(support, hipHeight, snap ? 1 : blend)
    hips.position.y = support - 0.18 * settle - 0.105 * crouch
    hips.position.x =
      0.105 * weightShift +
      (id === 2 ? 0.07 * straighten : 0) +
      0.046 * walk * Math.cos((phase - 0.34) * Math.PI) -
      0.055 * coil
    hips.rotation.x = lerp(
      hips.rotation.x,
      fall ? 1.32 + Math.min(0.9, -p.y * 0.18) : -0.66 * hit + 0.09 * walk - 0.1 * hang,
      pose,
    )
    hips.rotation.z = lerp(
      hips.rotation.z,
      fall ? 0.48 * Math.sin(clock * 5 + id) : bank + 0.044 * stride * walk + 0.2 * struggle,
      pose,
    )
    body.rotation.x = lerp(
      body.rotation.x,
      style.lean +
        0.13 * walk +
        0.42 * settle -
        0.23 * brake +
        0.22 * attack -
        0.24 * hang +
        0.74 * vault +
        0.4 * weightShift +
        (rescuing ? 1.13 - 0.28 * tension : 0) -
        0.12 * coil +
        0.54 * dash +
        0.46 * dive +
        0.1 * brace,
      p.dash || p.slam || impact ? blend : pose,
    )
    const sideHit = (p.vx * p.dz - p.vz * p.dx) * hit
    body.rotation.y = lerp(
      body.rotation.y,
      clamp(-sideHit * 0.05, -0.56, 0.56) +
        style.twist * idle +
        0.2 * stride * walk +
        coil * 0.38 -
        releaseTurn * attack +
        0.17 * struggle * Math.sin(clock * 13) +
        0.2 * brace,
      attack ? accent : pose,
    )
    body.rotation.z = 0.24 * heave + 0.32 * sway
    head.rotation.x = -body.rotation.x * 0.67 - 0.12 * hang - 0.06 * walk
    head.rotation.y = -body.rotation.y * 0.73 + clamp(pivot * 0.25, -0.42, 0.42)
    if (poseName === 'warm') {
      body.rotation.y += 0.018 * Math.sin(clock * 2.7)
      hips.position.x += 0.048 * breath
      hips.position.y -= 0.036 * (1 + Math.sin(clock * 4.1))
      head.rotation.y = 0.14 + 0.26 * Math.cos(clock * 1.35)
    }
    if (poseName === 'win') hips.position.y += 0.12 * Math.abs(Math.sin(clock * 5))
    // Cosmetic joints stay outside the IK chains. Reset their inertia on a cut.
    if (id === 0) {
      model.gear.rotation.z = lerp(
        model.gear.rotation.z,
        0.56 + (reduce ? 0 : bank * 1.1 - 0.14 * stride * walk),
        snap ? 1 : 1 - Math.exp(-11 * delta),
      )
      model.gear.rotation.x = reduce ? 0 : 0.19 * brake + 0.11 * settle
    } else if (id === 2) {
      hoodLag = reduce
        ? 0
        : clamp(
            hoodLag * Math.exp(-10 * delta) - turn * 0.15 - 0.18 * hit * Math.sin(clock * 10) * delta * 10,
            -0.27,
            0.27,
          )
      model.hood.rotation.set(reduce ? 0 : -0.11 * hit, hoodLag, reduce ? 0 : bank * 0.45)
    } else if (id === 3) {
      model.gear.position.y = 0.35 - 0.105 * sway
      model.gear.rotation.x = -0.19 * sway
      model.antenna.rotation.z = 0.52 * sway + (reduce ? 0 : bank + 0.12 * walk * stride)
    }
    // Unfold the legs just before contact and constrain both soles on landing.
    const landingBlend =
      !hit && !catching && p.held < 0 && floorY !== undefined && p.y > floorY && p.vy < 0
        ? 1 - smoothstep(root.position.y - floorY, 0, 0.52)
        : 0
    for (const l of limbs) {
      const side = l.side,
        wave = side * stride
      let thigh = -0.13,
        knee = 0.2
      let upper = -0.23 + wave * 0.87 * walk,
        fore = -0.48 - style.guard - 0.42 * walk,
        spread = side * (style.width + 0.1 * walk)
      upper += idle * (side * style.stagger - (id === 2 ? 0.84 : 0.04))
      fore -= idle * (id === 2 ? 0.44 : id === 3 && side === 1 ? 0.9 : 0.08)
      if (airborne) {
        thigh = side * (0.35 + 0.32 * tuck) - 0.23 - 0.34 * tuck
        knee = 0.44 + (0.38 + 0.55 * tuck) * (side > 0 ? 1 : 0.54)
        upper = -0.45 - side * 0.45 - 0.33 * tuck
        spread = side * (0.44 + (spring ? 0.43 : 0.15) + 0.15 * tuck)
      }
      if (reach) {
        upper = -1.48 + side * (0.11 + 0.18 * coil) + (rescuing ? 0.44 : 0)
        fore = -0.44 - 0.43 * coil
        spread = side * 0.18
      }
      if (attack) {
        upper = lerp(upper, -2.02 - side * 0.08, attack)
        fore = lerp(fore, -0.12, attack)
        spread = lerp(spread, side * 0.24, attack)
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
        if (side < 0 && p.hang > timing.hang - 0.21) upper = -0.72
        fore = -0.26 - 0.85 * (1 - hang)
        spread = side < 0 && p.hang > timing.hang - 0.21 ? -0.73 : side * 0.09
        thigh =
          -0.24 +
          0.2 * side +
          (reduce ? 0 : 0.28 * Math.sin(clock * 4 + side) * hang) -
          (side > 0 ? 1.42 : 0.58) * vault
        knee = 0.65 + 0.26 * side + (side > 0 ? 0.94 : 0.42) * vault
      }
      // Local action targets blend back into the current gait. Defense
      // keeps both feet planted, while a dash trails one leg behind.
      upper = lerp(upper, -1.42 + side * 0.14, brace)
      fore = lerp(fore, -1.37, brace)
      spread = lerp(spread, side * 0.31, brace)
      upper = lerp(upper, 0.78 - side * 0.23, dash)
      fore = lerp(fore, -0.47, dash)
      upper = lerp(upper, -2.75, dive)
      fore = lerp(fore, -0.45, dive)
      upper = lerp(upper, -0.46, impact)
      spread = lerp(spread, side * 0.64, impact)
      if (!grounded || hit) {
        l.leg.rotation.x = lerp(l.leg.rotation.x, lerp(thigh, -0.65, dive), pose)
        l.leg.rotation.z = lerp(l.leg.rotation.z, side * style.width * 0.39, pose)
        l.shin.rotation.x = lerp(l.shin.rotation.x, lerp(knee, 1.5, dive), pose)
        l.shoe.rotation.set(lerp(l.shoe.rotation.x, 0.16, pose), 0, 0)
      }
      if ((grounded && !hit) || landingBlend > 0) {
        const footPhase = (phase + (side < 0 ? 1 : 0)) % 2
        const lift = stepLift(footPhase) * walk * (1 - slip) + (side < 0 ? 0.125 * weightShift : 0)
        const forward =
          stepForward(footPhase, stepLength) * walk * (1 - slip) +
          0.09 * slip +
          side * (0.16 * tension + 0.12 * weightShift) +
          side * (style.stagger * 0.74 * idle + 0.12 * coil + 0.12 * heave + 0.2 * brace - 0.39 * dash)
        const width = side * (style.width * 0.38 + 0.068 * heave + 0.11 * brace + 0.08 * impact)
        const toe = lift * (1.45 - 1.8 * (footPhase - 0.68))
        let stepY = 0
        if (ramp) {
          point
            .set(l.leg.position.x + width, 0, forward)
            .multiplyScalar(root.scale.x)
            .applyQuaternion(root.quaternion)
            .add(root.position)
          const surface = groundHeight(mapId, round, point.x, point.z, t, root.position.y + 0.72)
          if (surface !== undefined) stepY = clamp((surface - root.position.y) / root.scale.x, -0.4, 0.4)
        }
        plant(
          l,
          width,
          forward,
          lift + stepY + (side > 0 ? 0.14 * dash : 0),
          toe,
          grounded ? 1 : landingBlend,
        )
      }
      if (poseName === 'warm') {
        upper = -0.56 + side * 0.37 * Math.cos(clock * 2.7)
        fore = -1.52 + 0.28 * Math.sin(clock * 2.7)
        spread = side * 0.28
      }
      if (poseName === 'win') {
        upper = -2.83 + 0.18 * Math.sin(clock * 7)
        fore = -0.34
        spread = side * 0.56
      }
      if (id === 3 && !grounded && !catching && !reach && !hit) spread += side * 0.55
      if (id === 1 && settle > 0.05) spread += side * settle
      if (straighten) {
        if (id === 2) upper -= 2 * straighten
        if (id === 3 && side < 0) fore -= 1.7 * straighten
        if (id === 1) spread += side * 0.8 * straighten
      }
      spread += side * 0.97 * Math.abs(sway)
      upper += windup * 0.69
      fore -= windup * 0.33
      const armBlend = windup || attack || p.dash || p.parry || p.slam || impact ? accent : pose
      l.arm.rotation.x = lerp(l.arm.rotation.x, upper, armBlend)
      l.arm.rotation.z = lerp(l.arm.rotation.z, spread, armBlend)
      l.elbow.rotation.x = lerp(l.elbow.rotation.x, fore, armBlend)
      l.hand.rotation.x = lerp(l.hand.rotation.x, reach || catching ? -1.28 : 0, accent)
      if ((catching && (side > 0 || p.hang <= timing.hang - 0.21)) || held) {
        const edge = catching || rescuing
        const contact = catching ? p : held!
        const hand = edge ? edgeHand(mapId, round, t, contact, catching ? side : -side) : undefined
        const y = edge ? contact.edgeY + (rescuing ? 0.16 : 0.045) : contact.y + 1.53
        touch(
          l,
          hand?.x ?? contact.x - p.dx * 0.22 + side * p.dz * 0.27,
          y,
          hand?.z ?? contact.z - p.dz * 0.22 - side * p.dx * 0.27,
          catching ? smoothstep(hang, 0.13, 0.55) : 1,
        )
      }
    }
    doll.solve(p, round, t, delta, reappear, mapId)
    const supportY = groundHeight(mapId, round, root.position.x, root.position.z, t, p.y + 0.08)
    const beneath = supportY !== undefined
    const altitude = Math.max(0, p.y - (supportY ?? 0))
    ring.visible = beneath && (me || aim)
    const aiming = intent && (intent.x || intent.z) && !catching && !rescuing
    if (beneath) {
      align(
        ring,
        root.position.x,
        root.position.z,
        supportY,
        Math.PI + (aiming ? Math.atan2(intent.x, intent.z) : yaw),
        mapId,
      )
      shadow.quaternion.copy(ring.quaternion)
    }
    ring.scale.setScalar(1 + (intent?.pulse ?? 0) * 0.135)
    ring.position.set(root.position.x, (supportY ?? 0) + 0.057, root.position.z)
    ring.material.color.set(me ? '#ffffff' : '#ffb545')
    arrow.visible = me
    shadow.position.set(root.position.x, (supportY ?? 0) + 0.037, root.position.z)
    shadow.visible = beneath
    shadow.scale.setScalar(1 + altitude * 0.1)
    shadow.material.opacity = 0.32 / (1 + altitude * 0.55)
    if (me && (airborne || (p.y >= 3.5 && speed > 0.26)) && !catching && p.held < 0) {
      let prevY = p.y
      for (let i = 1; i <= 80; i++) {
        const flight = i / 60,
          x = p.x + p.vx * flight,
          z = p.z + p.vz * flight
        const y = p.y + (grounded ? 8.35 : p.vy) * flight - 0.5 * gravity * flight * (flight + 1 / 60)
        const surface = groundHeight(mapId, round, x, z, t + flight, prevY + 0.01)
        if (surface !== undefined && y <= surface && y < prevY) {
          landing.visible = true
          landing.position.set(x, surface + 0.095, z)
          break
        }
        prevY = y
      }
      if (landing.visible)
        align(
          landing,
          landing.position.x,
          landing.position.z,
          landing.position.y - 0.095,
          reduce ? 0 : clock * 1.5,
          mapId,
        )
    }
    point.copy(root.position)
    point.y += catching ? 2.82 : 2.55
    point.project(cam)
    tag.style.left = (point.x + 1) * 50 + '%'
    tag.style.top = (1 - point.y) * 50 + '%'
    tag.classList.toggle('mine', me)
    const name = me ? '◆ DU · ' + p.name : p.name
    if (label.textContent !== name) label.textContent = name
    let hint = '',
      progress = -1,
      ready = false
    if (p.hang > 0) {
      progress = p.hang / timing.hang
      if (me) hint = p.held >= 0 ? 'Hilfe!' : bindings.jump + ' ↑'
    } else if (p.held >= 0) {
      progress = p.gripStep / gripSteps.release
      ready = !p.tried && canEscape(p.gripStep)
      if (me)
        hint = ready
          ? bindings.jump + ' · Befreien'
          : p.gripStep < gripSteps.start
            ? 'Bereitmachen'
            : 'Gepackt'
    } else if (reach) {
      progress = rescuing ? p.pull / timing.pull : p.gripStep / gripSteps.power
      ready = !rescuing && p.gripStep >= gripSteps.throw
      if (me)
        hint = rescuing
          ? 'Zurückziehen'
          : p.gripStep >= gripSteps.power
            ? bindings.push + ' · Kraftwurf'
            : ready
              ? bindings.push + ' · Wurf'
              : 'Ausholen'
    } else if (p.parry > 0) {
      hint = 'Parade'
      ready = true
    } else if (p.protectedAt >= 0 && t - p.protectedAt < 0.68) {
      hint = 'Geschützt!'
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
          save: p.assisted ? 'Zusammen gerettet!' : 'Gerettet!',
          slam: 'Aufprall!',
        } as Record<string, string>
      )[p.action]
      ready = true
    } else if (me && p.flash > 0 && p.action === 'miss') hint = 'Daneben!'
    else if (aim) hint = bindings.grab + ' · Griff'
    cue.hidden = !hint
    if (cue.textContent !== hint) cue.textContent = hint
    meter.hidden = progress < 0
    if (progress >= 0) meter.value = clamp(progress, 0, 1)
    tag.classList.toggle('ready', ready)
  }
  function display(rise: number, named: boolean, name: string, cam: T.Camera) {
    root.position.y = rise
    shadow.position.y = rise + 0.012
    tag.hidden = !named
    tag.classList.remove('mine', 'ready', 'below')
    tag.style.removeProperty('--pin')
    label.textContent = name
    point.copy(root.position)
    point.y += 2.61
    point.project(cam)
    tag.style.top = (1 - point.y) * 50 + '%'
    tag.style.left = (point.x + 1) * 50 + '%'
  }
  return { show, update, tag, doll, display, anchors: [root, head, ...limbs.map((l) => l.hand)] }
}
