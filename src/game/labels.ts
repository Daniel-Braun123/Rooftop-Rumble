import { Vector3, type Camera, type Object3D } from 'three'
import { surfacesFor, warningAt } from './rounds'
import type { State } from './arena'

type Box = { left: number; right: number; top: number; bottom: number }
type Marker = { tag: HTMLElement; anchors: Object3D[] }
const point = new Vector3()
const touches = (a: Box, b: Box) =>
  a.right + 4 > b.left && a.left - 4 < b.right && a.top - 5 < b.bottom && a.bottom + 5 > b.top
export function layoutLabels(s: State, camera: Camera, actors: Marker[], id: number) {
  const W = innerWidth,
    H = innerHeight
  const occupied: Box[] = []
  for (const el of document.querySelectorAll(
    '.clock,#variant,#warning,.standings,#combat,#actions,header aside,#retry,#repeat',
  )) {
    const box = el.getBoundingClientRect()
    if (box.width) occupied.push(box)
  }
  function project(box: Box, padding: number) {
    point.project(camera)
    const x = ((1 + point.x) * W) / 2,
      y = ((1 - point.y) * H) / 2
    box.left = Math.min(box.left, x - padding)
    box.right = Math.max(box.right, x + padding)
    box.top = Math.min(box.top, y - padding)
    box.bottom = Math.max(box.bottom, y + padding)
  }
  const bounds = () => ({ left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity })
  for (const tile of surfacesFor(s.mapId, s.round)) {
    if (!warningAt(tile.at, s.time)) continue
    const box = bounds()
    for (const x of [-0.5, 0.5])
      for (const z of [-0.5, 0.5]) {
        point.set(tile.x + x * tile.w, tile.y, tile.z + z * tile.d)
        project(box, 2)
      }
    occupied.push(box)
  }
  // Read all layout and final post-ragdoll matrices before writing any offsets.
  const markers = actors.flatMap(({ tag, anchors }, slot) => {
    if (tag.hidden) return []
    const box = bounds()
    for (const joint of anchors) {
      point.setFromMatrixPosition(joint.matrixWorld)
      project(box, H * 0.019)
    }
    occupied.push(box)
    const { width: w, height: h } = tag.getBoundingClientRect()
    return [
      {
        tag,
        feet: box.bottom,
        slot,
        w,
        h,
        x: (parseFloat(tag.style.left) * W) / 100,
        y: Math.min(box.top - 6, (parseFloat(tag.style.top) * H) / 100 - 6),
      },
    ]
  })
  markers.sort((a, b) => Number(b.slot === id) - Number(a.slot === id))
  for (const m of markers) {
    const { w, h, x, y, tag } = m
    const near = markers.find(
      (n) => n !== m && Math.abs(n.x - x) < (n.w + w) / 2 + 10 && Math.abs(n.y - y) < 65,
    )
    const side = near ? (x === near.x ? Math.sign(m.slot - near.slot) : Math.sign(x - near.x)) : 0
    const offset = side * Math.max(0, w / 2 + 5 - Math.abs((near?.x ?? x) - x) / 2)
    let best: Box | undefined,
      cost = Infinity
    for (const dy of [0, -16, -34, -54, -80, -112, 24, 52, 84, 118, 155, -155, 202, -202]) {
      for (const dx of [offset, 0, -w * 0.58, w * 0.58, -w, w, -w - 58, w + 58, -w - 125, w + 125]) {
        const left = Math.max(6, Math.min(W - w - 6, x + dx - w / 2)),
          bottom = y + dy
        if (bottom - h < 5 || bottom > H - 10) continue
        const b = { left, right: left + w, top: bottom - h, bottom }
        const distance = Math.abs(dx - offset) * 0.72 + Math.abs(dy) + (dy > 0 ? 30 : 0)
        if (distance >= cost || occupied.some((o) => touches(o, b))) continue
        best = b
        cost = distance
      }
      if (cost === 0) break
    }
    // Prefer a pin directly below the feet over a detached label on another floor.
    const left = Math.max(6, Math.min(W - w - 6, x - w / 2))
    const under = { left, right: left + w, top: m.feet + 10, bottom: m.feet + 10 + h }
    if (cost > 46 && under.bottom < H - 10 && !occupied.some((o) => touches(o, under))) best = under
    if (!best) continue
    tag.classList.toggle('below', best.top > m.feet)
    occupied.push(best)
    tag.style.left = best.left + w / 2 + 'px'
    tag.style.top = best.bottom + 'px'
    tag.style.setProperty('--pin', Math.max(7, Math.min(w - 7, x - best.left)) + 'px')
  }
}
