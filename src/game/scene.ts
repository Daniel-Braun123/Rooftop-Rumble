import * as T from 'three'
import { runner } from '../entities/runner'
import { layout, waves } from './rounds'
import { rings } from './rings'
import { target, type State } from './arena'
import { rooftop } from './roof'
import { debris } from './effects'

export function createScene() {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65))
  document.querySelector('#world')!.prepend(renderer.domElement)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(33, 1, 0.1, 180)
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
  renderer.shadowMap.enabled = true
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 0.1, far: 48 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0006
  const roof = rooftop(scene),
    fx = debris(scene),
    cues = rings(scene)
  const actors = [0, 1, 2, 3].map((id) => runner(scene, id))
  let zoom = 1,
    shake = 0,
    lastRound = -1,
    lastCode = '',
    snapshot: State | undefined,
    elapsed = 0
  function draw(
    s: State,
    id: number,
    delta: number,
    clock: number,
    reduce: boolean,
    bindings: Record<string, string>,
  ) {
    const reset = s.round !== lastRound || s.code !== lastCode
    if (reset) {
      zoom = 1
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
          if (!reduce && p.y === 0 && prev.vy < -4) fx.burst(p.x, 0, p.z, 'land')
        }
        if (!reduce)
          for (const tile of layout(s.round))
            if (snapshot.time < tile.at && s.time >= tile.at) fx.burst(tile.x, 0, tile.z, 'slab')
      }
      snapshot = s
      elapsed = 0
    } else if (s.phase === 'play') elapsed = Math.min(0.05, elapsed + delta)
    const t = s.time + elapsed
    const scale = s.time >= waves[5] ? 0.44 : s.time >= waves[4] ? 0.58 : s.time >= waves[3] ? 0.7 : 1
    const active = s.players.filter((p) => p.alive)
    // Keep jumpers and ledge hangs inside the frame as the roof contracts.
    const extent = active.reduce(
      (r, p) => Math.max(r, Math.abs(p.x) / 12, (Math.abs(p.z) + Math.max(0, p.y) * 0.65) / 12),
      0,
    )
    zoom += (Math.max(scale, Math.min(1, extent)) - zoom) * (reduce ? 1 : 1 - Math.exp(-delta * 2.7))
    const distance = 34.3 * zoom * Math.max(1, 1.47 / camera.aspect)
    shake = Math.max(0, shake - delta * 2.8)
    camera.position.set(
      reduce ? 0 : Math.sin(clock * 93) * shake * shake * 0.16,
      distance * 0.68,
      distance * 0.733 + 1.22 * zoom,
    )
    camera.lookAt(0, 0, 1.22 * zoom)
    camera.updateMatrixWorld()
    roof(t, delta, reduce, bounce, s.round)
    cues(s, t, reduce, reset)
    fx.draw(delta, reset || reduce)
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
        )
    }
    const taken: { x: number; y: number; w: number; h: number }[] = []
    for (const slot of [id, ...actors.map((_, i) => i).filter((i) => i !== id)]) {
      const tag = actors[slot].tag
      if (tag.hidden) continue
      const w = Math.min(170, (tag.textContent?.length ?? 0) * 6 + 16),
        h = tag.querySelector('small')!.hidden ? 22 : 40
      const x = (parseFloat(tag.style.left) * innerWidth) / 100
      let y = (parseFloat(tag.style.top) * innerHeight) / 100
      for (let j = 0; j < 4; j++) {
        const other = taken.find(
          (b) => Math.abs(b.x - x) < (w + b.w) / 2 && y > b.y - b.h - 3 && y - h < b.y + 3,
        )
        if (!other) break
        y = other.y - other.h - 4
      }
      taken.push({ x, y, w, h })
      tag.style.top = y + 'px'
    }
    renderer.render(scene, camera)
  }
  return {
    draw,
    impact: () => {
      shake = 0.8
    },
    renderer,
    get ragdolls() {
      return actors.filter((a) => a.doll.active && !a.tag.hidden).length
    },
  }
}
