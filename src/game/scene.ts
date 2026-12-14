import * as T from 'three'
import { runner } from '../entities/runner'
import { layoutLabels } from './labels'
import { groundHeight, isGrounded, surfacesFor } from './rounds'
import { rings } from './rings'
import { target, player, names, colors, type State } from './arena'
import { rooftop } from './roof'
import { debris, splashes } from './effects'
import type { Reaction } from './arena'
import { mapView } from './map-view'

import { harbour } from './harbour'
export function createScene() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65))
  document.querySelector('#world')!.prepend(renderer.domElement)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(33, 1, 0.1, 330)
  function resize() {
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)
  scene.add(new T.HemisphereLight(0xe4eeff, 0x6a7892, 1.42))
  const sun = new T.DirectionalLight(0xffdcaf, 2.15)
  sun.position.set(-11, 16, -7)
  const rim = new T.DirectionalLight(0x9bd5f7, 1.13)
  rim.position.set(6, 7, 9)
  scene.add(sun, rim)
  const edgeLight = new T.DirectionalLight('#ff9755', 3.3)
  edgeLight.position.set(-5, 2, -4)
  scene.add(edgeLight)
  renderer.shadowMap.enabled = true
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 0.1, far: 48 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0006
  const city = harbour(scene)
  const stage = new T.Group()
  scene.add(stage)
  const podiums = colors.map((color) => {
    const base = new T.Mesh(
      new T.CylinderGeometry(0.87, 0.98, 1, 32),
      new T.MeshStandardMaterial({ color: '#233349' }),
    )
    const stripe = new T.Mesh(
      new T.CylinderGeometry(0.89, 0.89, 0.06, 32),
      new T.MeshBasicMaterial({ color }),
    )
    base.add(stripe)
    stripe.position.y = 0.414
    scene.add(base)
    return base
  })
  let low = false
  function quality(value: string) {
    low = value === 'low'
    renderer.shadowMap.enabled = !low
    sun.castShadow = !low
    renderer.setPixelRatio(low ? Math.min(devicePixelRatio, 0.75) : Math.min(devicePixelRatio, 1.5))
    resize()
  }
  const originalRoof = new T.Group()
  stage.add(originalRoof)
  const roof = rooftop(originalRoof),
    drawMap = mapView(stage),
    fx = debris(stage),
    water = splashes(stage),
    cues = rings(stage)
  const actors = [0, 1, 2, 3].map((id) => runner(scene, id))
  const models = names.map((n, i) => Object.assign(player(i, n), { alive: true }))
  let closeTime = 0,
    focus = 0,
    zoom = 34,
    cx = 0,
    cz = 0,
    cy = 0,
    angle = 0,
    sidestep = 0,
    previousSkin = -1,
    previousMode = '',
    spin = 0,
    shake = 0,
    lastRound = -1,
    lastCode = '',
    snapshot: State | undefined,
    elapsed = 0
  function terrace(
    s: State | undefined,
    id: number,
    skin: number,
    selection: boolean,
    delta: number,
    clock: number,
    reduce: boolean,
  ) {
    const awards = s?.phase === 'end',
      lobby = s?.phase === 'lobby'
    const roster = s?.result?.players ?? s?.players ?? []
    const lineup = awards || lobby ? roster.map((p) => p.id) : selection ? [0, 1, 2, 3] : [skin]
    const mode = awards ? 'end' : lobby ? 'lobby' : selection ? 'selection' : 'menu'
    const switched = previousMode !== mode
    if (switched) {
      angle = 0
      previousMode = mode
    }
    if (previousSkin !== skin) {
      previousSkin = skin
      spin = reduce || switched ? 0 : -0.92
      angle = 0
    }
    spin *= Math.exp(-delta * 6)
    snapshot = undefined
    stage.visible = false
    const a = camera.aspect
    const group = lineup.length > 1
    const d = group ? Math.max(7.5, (lineup.length * 1.86 + 0.44) / (0.32 * a)) : 5.75
    const px = awards ? 0.175 : group || lobby ? 0.207 : 0.196
    camera.setViewOffset(innerWidth, innerHeight, -innerWidth * px, 0, innerWidth, innerHeight)
    camera.position.set(reduce ? 0 : Math.sin(clock * 0.34) * 0.36, group ? 2.45 : 1.22, d)
    camera.lookAt(0, awards ? 1.77 : 1.26, 0)
    camera.updateMatrixWorld()
    edgeLight.visible = true
    city('terrasse', reduce ? 0 : clock, low, camera)
    for (const [i, actor] of actors.entries()) {
      const j = lineup.indexOf(i),
        base = podiums[i]
      base.visible = j >= 0 && (awards || selection || !!lobby)
      if (j < 0) {
        actor.show(false)
        continue
      }
      const selected = i === (lobby ? id : skin)
      const p = models[i]
      p.x = (j - (lineup.length - 1) / 2) * 1.87
      p.z = group && selected && !awards ? 0.48 : 0
      const win = awards && s.result?.winner === i
      const rise = awards ? (win ? 0.97 : 0.17) : selected ? 0.22 : 0.08
      base.position.set(p.x, rise / 2, p.z)
      base.scale.y = rise
      const turn = angle + (selected ? spin : 0) - (group ? p.x * 0.08 : 0.42)
      p.dx = Math.sin(turn)
      p.dz = Math.cos(turn)
      actor.update(
        p,
        false,
        false,
        camera,
        delta,
        reduce ? 0 : clock,
        0,
        1,
        switched,
        {},
        reduce,
        false,
        0,
        'baustellendach',
        undefined,
        win ? 'win' : group ? 'pose' : 'warm',
      )
      actor.display(
        base.visible ? rise : 0,
        group || !!lobby,
        awards || lobby ? roster[j].name : names[i],
        camera,
      )
    }
    renderer.render(scene, camera)
  }
  const intent = { x: 0, z: 0, pulse: 0, action: '' }
  const probe = new T.Vector3()
  function draw(
    s: State,
    id: number,
    delta: number,
    clock: number,
    reduce: boolean,
    bindings: Record<string, string>,
  ) {
    previousMode = ''
    podiums.forEach((m) => (m.visible = false))
    if (camera.view?.enabled) camera.clearViewOffset()
    stage.visible = true

    const original = s.mapId === 'baustellendach'
    const reset =
      s.round !== lastRound ||
      s.code !== lastCode ||
      s.mapId !== snapshot?.mapId ||
      (snapshot.time > 0 && s.time === 0)
    if (reset) {
      zoom = 34
      closeTime = focus = 0
      shake = 0
      lastRound = s.round
      lastCode = s.code
    }
    let bounce = false
    if (snapshot !== s) {
      if (!reset && snapshot && s.phase === 'play') {
        for (const p of s.players) {
          const prev = snapshot.players.find((q) => q.id === p.id)
          if (!prev || !p.alive) continue
          if (p.flash > 0 && (p.flash > prev.flash || p.action !== prev.action)) {
            if (p.action === 'hit' && !reduce) fx.burst(p.x, p.y + 1.25, p.z, 'hit', p.vx * 0.24, p.vz * 0.24)
            if (p.action === 'spring') bounce = true
          }
          if (!reduce && isGrounded(s.mapId, s.round, p, s.time)) {
            const diff = Math.hypot(p.vx, p.vz) - Math.hypot(prev.vx, prev.vz)
            if (Math.abs(diff) > 3.3) fx.burst(p.x, p.y, p.z, 'land')
          }
          if (!reduce && prev.vy < -4 && isGrounded(s.mapId, s.round, p, s.time))
            fx.burst(p.x, p.y, p.z, 'land')
        }
        if (!reduce)
          for (const tile of surfacesFor(s.mapId, s.round))
            if (snapshot.time < tile.at && s.time >= tile.at) fx.burst(tile.x, tile.y, tile.z, 'slab')
            else if (snapshot.time < tile.at - 1.3 && s.time >= tile.at - 1.3)
              fx.burst(tile.x, tile.y, tile.z, 'land')
      }
      snapshot = s
      elapsed = 0
    } else if (s.phase === 'play') elapsed = Math.min(0.05, elapsed + delta)
    const t = s.time
    const active = s.players.filter((p) => p.alive)
    const elevated = s.mapId === 'parkdeck' || s.mapId === 'werft'
    const tracked = active.filter((p) => p.y >= -1.6 || p.hang || p.climb)
    const safe = surfacesFor(s.mapId, s.round).filter((tile) => tile.at > s.time)
    const points = tracked.length ? tracked : safe
    function center(k: 'x' | 'z' | 'y') {
      const values = points.map((p) => p[k])
      return (Math.min(...values) + Math.max(...values)) * 0.5
    }
    const [a, b] = tracked
    const retreat = tracked.some((p) => p.stun > 0 || (p.flash > 0 && ['throw', 'power'].includes(p.action)))
    const duel =
      !reduce &&
      s.phase === 'play' &&
      active.length === 2 &&
      tracked.length === 2 &&
      !retreat &&
      Math.hypot(a.x - b.x, a.z - b.z) < (focus > 0.25 ? 4.7 : 3.7) &&
      Math.abs(a.y - b.y) < 2.35
    closeTime = duel ? closeTime + delta : 0
    const tight = closeTime >= 0.5
    focus = reduce ? 0 : T.MathUtils.damp(focus, tight ? 1 : 0, tight ? 4.2 : 9, delta)
    const thrower = tracked.find((p) => p.holding >= 0)
    const lead = thrower && !tracked.some((p) => p.hang) ? focus * 1.1 : 0
    const follow = reset ? 1 : 1 - Math.exp(-delta * 3.5)
    cx += (center('x') * (0.63 + focus * 0.22) + (thrower?.dx ?? 0) * lead - cx) * follow
    cz += (center('z') * (0.64 + focus * 0.16) + (thrower?.dz ?? 0) * lead - cz) * follow
    cy +=
      (T.MathUtils.lerp(
        (elevated ? 1.44 : 0) + Math.max(0, center('y')) * 0.17,
        Math.max(0, center('y')) + 0.65,
        focus * 0.45,
      ) -
        cy) *
      follow
    // At the quay the near crossing would mask the water six metres below.
    // Frame the channel from above without tracking a falling runner vertically.
    const sin = s.mapId === 'frachtkai' ? T.MathUtils.lerp(0.845, 0.69, focus) : elevated ? 0.79 : 0.69,
      cos = Math.sqrt(1 - sin * sin)
    const tan = Math.tan((camera.fov * Math.PI) / 360)
    const focusZ = cz + zoom * 0.034
    function fit(x: number, y: number, z: number) {
      const dz = z - focusZ,
        dy = y - cy,
        v = cos * dy - sin * dz
      return (
        dy * sin +
        cos * dz +
        Math.max(Math.abs(x - cx) / (camera.aspect * 0.84), Math.abs(v) / (v > 0 ? 0.69 : 0.85)) / tan
      )
    }
    let desired = 15
    for (const p of tracked)
      desired = Math.max(
        desired,
        fit(p.x, p.y + 3.06, p.z - 1),
        fit(p.x, p.y - 1, p.z + 1),
        fit(p.x + Math.sign(p.x - cx) * 2, p.y, p.z),
      )
    // Reserve room on either side of the lip and along the projected flight.
    for (const p of tracked) {
      if (p.hang || p.climb)
        desired = Math.max(desired, fit(p.edgeX, p.edgeY + 1, p.edgeZ), fit(p.edgeX, p.edgeY - 2.6, p.edgeZ))
      if (!focus) continue
      const length = p.holding >= 0 ? 7 : 3.8
      for (const d of [1, length]) {
        const x = p.x + p.dx * d,
          z = p.z + p.dz * d
        const y = groundHeight(s.mapId, s.round, x, z, s.time + 0.55, p.y + 0.5)
        desired = Math.max(desired, fit(x, y ?? 0, z), fit(x, p.y + 2.6, z))
      }
    }
    let overview = elevated ? 37.5 : s.mapId === 'radar' ? 33 : 15
    for (const tile of safe) {
      const factor = original ? 1.06 : 1.04
      overview = Math.max(
        overview,
        fit(tile.x * factor, tile.y, tile.z * factor - 1.5),
        fit(tile.x * factor, tile.y, tile.z * factor + 1.5),
      )
    }
    desired = Math.max(
      desired,
      T.MathUtils.lerp(overview, (elevated ? Math.min(overview, 38) : overview) / 1.21, focus),
    )
    zoom = reset
      ? desired
      : T.MathUtils.lerp(zoom, desired, 1 - Math.exp(-delta * (desired > zoom ? 10 : tight ? 4.5 : 1.85)))
    const distance = Math.max(zoom, desired * 0.94)
    shake = Math.max(0, shake - delta * 2.8)
    camera.position.set(
      cx + sidestep + (reduce ? 0 : Math.sin(clock * 93) * shake * shake * 0.16),
      cy + distance * sin,
      focusZ + distance * cos,
    )
    camera.lookAt(cx, cy, focusZ)
    camera.updateMatrixWorld()
    edgeLight.visible = false
    city(s.mapId, reduce ? 0 : clock, low, camera)
    originalRoof.visible = original
    if (original) roof(t, delta, reduce, bounce, s.round)
    drawMap(s.mapId, t, reduce, camera.position, active)
    cues.draw(s, t, reduce, reset, delta)
    fx.draw(delta, reset)
    water.draw(delta, low, reduce)
    const me = s.players.find((p) => p.id === id)
    const aim =
      me?.alive &&
      me.held < 0 &&
      me.holding < 0 &&
      me.stun <= 0 &&
      me.cd <= 0 &&
      !me.hang &&
      !me.climb &&
      me.y >= 0 &&
      !me.dash &&
      !me.parry &&
      !me.slam
        ? target(s, me)
        : null
    for (let i = 0; i < actors.length; i++) {
      const p = s.players.find((q) => q.id === i)
      if (!p) actors[i].show(false)
      else
        actors[i].update(
          p,
          p === me,
          p === aim,
          camera,
          delta,
          clock,
          s.time,
          s.round,
          reset,
          bindings,
          reduce,
          p.holding >= 0 && s.players.some((q) => q.id === p.holding && q.hang > 0),
          elapsed,
          s.mapId,
          s.players.find((q) => q.id === p.holding),
          s.phase === 'score' && p.id === s.winner ? 'win' : '',
          p === me && s.phase === 'play' ? intent : undefined,
        )
    }
    renderer.render(scene, camera)
    layoutLabels(s, camera, actors, id)
    intent.pulse = Math.max(0, intent.pulse - delta * 6)
  }
  return {
    draw,
    reaction(e: Reaction, reduce: boolean) {
      if (e.kind === 'splash') water.start(e)
      if (e.kind === 'cover') cues.block(e.id, e.x, e.z)
      if (e.kind === 'catch' && snapshot?.mapId === 'baustellendach')
        fx.burst(e.x, 0, e.z, 'grit', -e.dx, -e.dz, reduce || low)
    },
    clearReactions() {
      water.clear()
      fx.draw(0, true)
    },
    terrace,
    quality,
    framing: () => ({
      focus,
      within: actors
        .filter((a) => !a.tag.hidden)
        .map((a) =>
          a.anchors.every((node) => {
            probe.setFromMatrixPosition(node.matrixWorld).project(camera)
            return Math.abs(probe.x) < 0.97 && Math.abs(probe.y) < 0.96 && Math.abs(probe.z) < 1
          }),
        ),
    }),
    clearIntent: () => Object.assign(intent, { x: 0, z: 0, pulse: 0, action: '' }),
    intent: (x: number, z: number, edge: string) => {
      if (edge) {
        intent.action = edge === 'key' && (x || z) && (x !== intent.x || z !== intent.z) ? 'turn' : edge
        intent.pulse = 1
      }
      intent.x = x
      intent.z = z
    },
    turn: (by: number) => (angle += by),
    shift: (by: number) => {
      if (import.meta.env.DEV) sidestep = by
    },
    camera,
    impact: () => {
      shake = 0.8
    },
    renderer,
    get ragdolls() {
      return actors.filter((a) => a.doll.active && !a.tag.hidden).length
    },
  }
}
