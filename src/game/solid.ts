import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Build rigid pieces in local coordinates and bake them into one draw call per joint or prop.
export const cube = new T.BoxGeometry()
export const orb = new T.SphereGeometry(0.5, 14, 10)
export function profile(rings: [number, number][], sides = 12) {
  return new T.LatheGeometry(
    rings.map(([y, radius]) => new T.Vector2(radius, y)),
    sides,
  )
}
const painted = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.79, metalness: 0.12 })
export function joint(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const group = new T.Group()
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

export function solid(
  parent: T.Object3D,
  shape: T.BufferGeometry,
  color: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const mesh = new T.Mesh(shape, painted)
  mesh.userData.paint = color
  mesh.position.set(x, y, z)
  mesh.scale.set(w, h, d)
  parent.add(mesh)
  return mesh
}

export function bake(group: T.Object3D, castsShadow = false) {
  const parts: T.BufferGeometry[] = []
  for (const piece of [...group.children]) {
    if (!(piece instanceof T.Mesh) || !piece.userData.paint) continue
    piece.updateMatrix()
    const geometry = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry.clone()
    geometry.applyMatrix4(piece.matrix)
    const color = new T.Color(piece.userData.paint)
    const rgb = new Float32Array(geometry.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    geometry.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(geometry)
    group.remove(piece)
  }
  if (!parts.length) return
  const mesh = new T.Mesh(mergeGeometries(parts)!, painted)
  mesh.castShadow = castsShadow
  mesh.receiveShadow = true
  group.add(mesh)
  parts.forEach((part) => part.dispose())
}
