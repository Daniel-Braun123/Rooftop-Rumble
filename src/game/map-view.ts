import * as T from 'three'
import { inside, newMaps, surfaceHeight, type MapId, type NewMapId, type Surface } from './maps'
import type { Player } from './arena'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createSeededRandom } from '../utils/random'
import { pulseAt, warningAt, warningLead } from './rounds'
import { breakWarning } from './roof'
import { makeCovers } from './covers'
import { cube } from './solid'

function platformGeometry(w: number, d: number, thickness: number, slopeX = 0, slopeZ = 0) {
  const geometry = new T.BoxGeometry(w, thickness, d)
  const positions = geometry.attributes.position
  for (let i = 0; i < positions.count; i++) {
    positions.setY(i, positions.getY(i) + positions.getX(i) * slopeX + positions.getZ(i) * slopeZ)
  }
  geometry.computeVertexNormals()
  return geometry
}

function obstructs(s: Surface, camera: T.Vector3, p: Pick<Player, 'x' | 'y' | 'z'>) {
  const atPlayer = surfaceHeight(s, p.x, p.z)
  const below = atPlayer - (p.y + 1.1)
  if (below <= 0) return false
  const above = camera.y - surfaceHeight(s, camera.x, camera.z)
  if (above <= 0) return false
  const fraction = below / (above + below)
  return (
    fraction < 1 &&
    inside(s, T.MathUtils.lerp(p.x, camera.x, fraction), T.MathUtils.lerp(p.z, camera.z, fraction))
  )
}

// Merge static markings per slab. Their opacity still follows the local sight line.
function batch(group: T.Group) {
  const buckets = new Map<T.Material, T.BufferGeometry[]>()
  for (const mesh of [...group.children]) {
    if (!(mesh instanceof T.Mesh) || Array.isArray(mesh.material) || mesh.castShadow || mesh.userData.dynamic)
      continue
    mesh.updateMatrix()
    if (!buckets.has(mesh.material)) buckets.set(mesh.material, [])
    buckets.get(mesh.material)!.push(mesh.geometry.clone().applyMatrix4(mesh.matrix))
    group.remove(mesh)
  }
  for (const [mat, parts] of buckets) {
    const mesh = new T.Mesh(mergeGeometries(parts)!, mat)
    mesh.receiveShadow = true
    group.add(mesh)
    parts.forEach((p) => p.dispose())
  }
}

function flooring(id: NewMapId) {
  const rand = createSeededRandom(321)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#f9fbff'
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 370; i++) {
    const x = rand() * 512,
      y = rand() * 512,
      r = rand() * 48 + 3
    const shade = ctx.createRadialGradient(x, y, 0, x, y, r)
    shade.addColorStop(0, '#1d2c481a')
    shade.addColorStop(1, '#192a4200')
    ctx.fillStyle = shade
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff65' : '#10213b35'
    ctx.fillRect(rand() * 512, rand() * 512, rand() * 5 + 1, rand() * 2 + 1)
  }
  for (let j = 0; j < 4; j++) {
    const g = ctx.createLinearGradient(0, 0, 0, 60)
    g.addColorStop(0, '#11223987')
    g.addColorStop(1, '#152c4900')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 60)
    ctx.strokeStyle = '#24344c55'
    ctx.lineWidth = 3
    ctx.strokeRect(17, 17, 478, 478)
    for (const x of [51, 461]) {
      ctx.fillStyle = '#263448'
      ctx.beginPath()
      ctx.arc(x, 49, 9, 0, 2 * Math.PI)
      ctx.fill()
      ctx.fillStyle = '#adbdc5'
      ctx.fillRect(x - 5, 43, 10, 9)
    }
    ctx.translate(512, 0)
    ctx.rotate(Math.PI / 2)
  }
  if (id === 'werft') {
    for (let i = 0; i < 24; i++)
      for (let j = 0; j < 24; j++) {
        ctx.fillStyle = '#13304842'
        ctx.save()
        ctx.translate(i * 19 + 37, j * 19 + 37)
        ctx.rotate(i % 2 ? 0.7 : -0.7)
        ctx.fillRect(-6, -2, 12, 4)
        ctx.restore()
      }
  }
  if (id === 'radar') {
    ctx.strokeStyle = '#fbfbff88'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(256, 256, 158, 0, Math.PI * 2)
    ctx.stroke()
    for (let i = 0; i < 40; i++) {
      ctx.save()
      ctx.translate(256, 256)
      ctx.rotate((i * Math.PI) / 20)
      ctx.fillStyle = '#28385677'
      ctx.fillRect(-3, 161, 6, i % 5 ? 10 : 29)
      ctx.restore()
    }
  }
  if (id === 'frachtkai') {
    for (let i = 0; i < 6; i++)
      for (let k = 0; k < 8; k++) {
        ctx.fillStyle = '#6b423036'
        ctx.fillRect(20 + i * 82 + rand() * 53, k * 64, rand() * 15, rand() * 122)
      }
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
function createMap(id: NewMapId, group: T.Group) {
  const map = newMaps[id]
  const material = (color: string) => new T.MeshLambertMaterial({ color })
  const texture = flooring(id)
  const structure = material('#283744')
  const metal = material(map.trim)

  function box(
    parent: T.Object3D,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const mesh = new T.Mesh(cube, mat)
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  for (const x of [-5.3, 5.3])
    for (const z of [-5.3, 5.3]) {
      box(group, structure, x, -7, z, 0.62, 12.8, 0.62)
      for (const y of [-1.25, -2.05, -5.8]) box(group, metal, x, y, z, 0.78, 0.14, 0.78)
    }
  const foundations = id === 'frachtkai' ? [-5.7, 5.7] : [0]
  for (const x of foundations) {
    const width = id === 'frachtkai' ? 5.8 : 10.8
    box(group, structure, x, -11.8, 0, width, 9.5, 10.8)
    for (const y of [-9.2, -11.9, -14.6]) box(group, metal, x, y, 0, width + 0.16, 0.15, 10.96)
  }
  if (id === 'radar') {
    const hub = new T.Mesh(new T.CylinderGeometry(1.48, 1.48, 0.028, 48), metal)
    hub.position.y = 0.027
    hub.receiveShadow = true
    group.add(hub)
    const face = new T.Mesh(new T.CylinderGeometry(1.36, 1.36, 0.045, 48), structure)
    face.position.y = 0.032
    face.receiveShadow = true
    group.add(face)
    box(group, metal, 0, 0.06, 0, 0.06, 0.012, 2.45)
    box(group, metal, 0, 0.06, 0, 2.45, 0.012, 0.06)
  }

  const crack = breakWarning()
  const shelters = new T.Group()
  if (id === 'radar') {
    group.add(shelters)
    // Clip the two extreme rays through each box to the central 12 m square.
    for (const c of map.covers) {
      const x = Math.abs(c.x),
        z = Math.abs(c.z),
        a = x - c.w / 2,
        b = z + c.d / 2
      const polygon = new T.Shape()
      polygon.moveTo(a, a)
      polygon.lineTo(b, a)
      polygon.lineTo(6, (6 * a) / b)
      polygon.lineTo(6, 6)
      polygon.lineTo((6 * a) / b, 6)
      polygon.lineTo(a, b)
      polygon.closePath()
      const shade = new T.Mesh(
        new T.ShapeGeometry(polygon),
        new T.MeshBasicMaterial({
          color: '#69ffe3',
          side: T.DoubleSide,
          transparent: true,
          opacity: 0.39,
          depthWrite: false,
        }),
      )
      shade.rotation.x = Math.PI / 2
      shade.position.y = 0.056
      shade.scale.set(Math.sign(c.x), Math.sign(c.z), 1)
      shelters.add(shade)
    }
  }
  // A circular window around each line of sight preserves the rest of the upper route.
  const sight = Array.from({ length: 7 }, () => new T.Vector3())
  const cutaway = (material: T.MeshLambertMaterial) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.sight = { value: sight }
      shader.vertexShader =
        'varying vec3 worldPoint;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
       #include <project_vertex>
       worldPoint=(modelMatrix*vec4(transformed,1.)).xyz;`,
        )
      shader.fragmentShader =
        'varying vec3 worldPoint; uniform vec3 sight[7];\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
       float clarity=1.;
       for(int i=0;i<7;i++){
         vec3 diff=worldPoint-sight[i];
         if(diff.y<=0.)continue;
         vec3 ray=normalize(cameraPosition-sight[i]);
         float radius=length(diff-ray*dot(ray,diff));
         clarity=min(clarity,i<4?smoothstep(1.35,2.85,radius):mix(.2,1.,smoothstep(1.35,2.35,radius)));
       }
       diffuseColor.a=mix(opacity,1.,clarity);
       #include <opaque_fragment>`,
        )
    }
  }
  const blocks = map.surfaces.map((s, i) => {
    const root = new T.Group()
    root.position.set(s.x, s.y, s.z)
    group.add(root)
    const elevated = s.y > 0
    const ramp = !!(s.slopeX || s.slopeZ)
    const top = material(elevated ? map.upper : map.deck)
    top.map = texture
    const crossing = id === 'frachtkai' && s.x === 0
    top.color.multiplyScalar(crossing ? 1.65 : 1.24 + (i % 3) * 0.035)
    const color = top.color.clone()
    const rim = material('#2e3c4a')
    const trim = material(map.trim)
    const paint = material(elevated ? '#dbe4e0' : '#9daeb7')
    const cut = new T.Mesh(platformGeometry(s.w - 0.018, s.d - 0.018, 0.32, s.slopeX, s.slopeZ), [
      rim,
      rim,
      top,
      rim,
      rim,
      rim,
    ])
    cut.position.y = -0.16
    cut.receiveShadow = true
    root.add(cut)
    function band(x: number, z: number, w: number, d: number, mat: T.Material) {
      const strip = new T.Mesh(platformGeometry(w, d, 0.026, s.slopeX, s.slopeZ), mat)
      strip.position.set(x, surfaceHeight(s, s.x + x, s.z + z) - s.y + 0.012, z)
      root.add(strip)
    }
    for (const side of [-1, 1]) {
      band(side * (s.w / 2 - 0.1), 0, 0.068, s.d - 0.1, ramp || elevated ? trim : paint)
      band(0, side * (s.d / 2 - 0.1), s.w - 0.1, 0.068, ramp || elevated ? trim : paint)
    }
    if (ramp) {
      for (const step of [-0.31, -0.15, 0, 0.15, 0.31]) {
        if (s.slopeX) band(step * s.w, 0, 0.07, s.d * 0.77, paint)
        else band(0, step * s.d, s.w * 0.77, 0.07, paint)
      }
    } else {
      for (const x of [-1, 1])
        for (const z of [-1, 1]) band(x * (s.w / 2 - 0.26), z * (s.d / 2 - 0.26), 0.13, 0.13, trim)
      if (crossing) {
        for (const sign of [-1, 1])
          for (const offset of [-0.46, 0, 0.46]) band(offset * s.w, sign * s.d * 0.32, 0.22, 0.11, trim)
      }
      if (id === 'parkdeck' && elevated && s.w > 10) {
        const outer = Math.sign(s.z)
        band(0, outer * 1.8, 8.5, 0.065, paint)
        for (const x of [-4.25, -2.13, 0, 2.13, 4.25]) band(x, outer * 0.99, 0.065, 1.65, paint)
      }
      if (id === 'werft' && elevated && s.d > 10)
        for (const z of [-4, -2, 0, 2, 4]) band(0, z, 0.065, 0.86, trim)
    }
    if (!ramp) {
      for (const sign of [-1, 1]) {
        const z = sign * (s.d / 2 - 0.16)
        box(root, rim, 0, -0.39, z, s.w, 0.14, 0.17)
        if (crossing || id === 'werft') {
          const deep = crossing ? 0.96 : 0.44
          const base = crossing && s.z === 0 ? metal : rim
          box(root, base, 0, -deep - 0.38, z, s.w, 0.13, 0.15)
          for (let i = 0; i < 6; i++)
            box(
              root,
              base,
              s.w * ((i + 0.5) / 6 - 0.5),
              -0.38 - deep / 2,
              z,
              0.088,
              Math.hypot(s.w / 6, deep),
              0.08,
            ).rotation.z = (i % 2 ? 1 : -1) * Math.atan2(s.w / 6, deep)
        }
        if (id === 'parkdeck') {
          box(root, trim, 0, -0.17, z + sign * 0.17, s.w - 0.08, 0.078, 0.04)
          if (!elevated) for (const offset of [-0.9, 0.9]) band(offset, sign * 1.35, 0.95, 0.052, paint)
        }
        if (id === 'radar') for (let k = -1; k <= 1; k++) band(k * 0.28, sign * 1.66, 0.14, 0.19, trim)
        if (id === 'frachtkai' && !crossing)
          for (let k = -2; k <= 2; k++) band(k * 0.68, sign * 0.91, 0.025, 1.68, rim)
      }
    }
    if (id === 'parkdeck' && !ramp && Math.abs(s.x) < 0.1 && Math.abs(s.z) >= 3.9 && s.at === Infinity) {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 128
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = map.trim
      ctx.font = 'bold 92px Arial'
      ctx.textAlign = 'center'
      ctx.fillText(elevated ? '02' : '01', 64, 98)
      const tex = new T.CanvasTexture(canvas)
      tex.colorSpace = T.SRGBColorSpace
      const decal = new T.MeshLambertMaterial({ map: tex, alphaTest: 0.5 })
      const sign = new T.Mesh(new T.PlaneGeometry(1.95, 1.95), decal)
      sign.rotation.x = -Math.PI / 2
      sign.position.y = 0.03
      root.add(sign)
      if (elevated) sign.userData.dynamic = true
    }
    if (ramp) {
      for (const j of [-1, 0, 1])
        for (const side of [-1, 1]) {
          const marker = new T.Mesh(platformGeometry(0.7, 0.12, 0.028), paint)
          if (s.slopeZ) {
            marker.position.set(side * 0.28, 0.084 + j * s.slopeZ, j)
            marker.rotation.order = 'XYZ'
            marker.rotation.x = -Math.atan(s.slopeZ)
            marker.rotation.y = side * Math.sign(s.slopeZ) * 0.62
          } else if (s.slopeX) {
            marker.position.set(j, 0.084 + j * s.slopeX, side * 0.28)
            marker.rotation.order = 'ZXY'
            marker.rotation.z = Math.atan(s.slopeX)
            marker.rotation.y = Math.PI / 2 - side * Math.sign(s.slopeX) * 0.62
          }
          root.add(marker)
        }
    }
    if (!ramp)
      for (const edge of [-1, 1]) {
        const outside = Math.abs(s.x + (edge * s.w) / 2) > 9.9
        if (outside || crossing || id === 'radar')
          for (let j = -2; j <= 2; j++)
            band(edge * (s.w / 2 - 0.2), j * s.d * 0.134, 0.19, 0.175, j % 2 ? rim : trim)
      }
    batch(root)
    const alarm = new T.Mesh(new T.PlaneGeometry(s.w - 0.08, s.d - 0.08), crack)
    if (isFinite(s.at)) {
      alarm.position.y = 0.044
      alarm.rotation.x = -Math.PI / 2
      root.add(alarm)
    }
    return {
      s,
      root,
      top,
      color,
      alarm,
      materials: [
        top,
        rim,
        trim,
        paint,
        ...root.children
          .filter((m) => m.userData.dynamic)
          .map((m) => (m as T.Mesh).material as T.MeshLambertMaterial),
      ],
    }
  })

  for (const block of blocks) if (block.s.y > 0) block.materials.forEach(cutaway)
  const drawCovers = makeCovers(id, group)
  batch(group)
  function fade(materials: T.MeshLambertMaterial[], transparent: boolean) {
    for (const mat of materials) {
      if (mat.transparent === transparent) continue
      mat.transparent = transparent
      mat.depthWrite = !transparent
      mat.opacity = transparent ? 0.18 : 1
      mat.needsUpdate = true
    }
  }

  const warning = new T.Color('#fd731a')
  const ribs = map.surfaces.filter((s) => id === 'werft' && isFinite(s.at))
  return (time: number, reduce: boolean, camera: T.Vector3, players: Player[]) => {
    sight.forEach((v, i) => {
      // Show the lower crosswalk through the viaduct during its warning and fall.
      const slab = ribs[i - 4]
      if (slab && time >= slab.at - warningLead && time < slab.at + 1.38) {
        v.set(slab.x, 0.04, slab.z)
        return
      }
      const p = players[i]
      if (p) v.set(p.x, p.y + 1.06, p.z)
      else v.set(0, 100, 0)
    })
    shelters.visible = id === 'radar' && !!pulseAt(1, time, id)
    crack.emissive.setRGB(reduce ? 0.07 : 0.14 + 0.1 * Math.sin(time * 5), 0.03, 0)
    for (const { s, root, top, color, alarm, materials } of blocks) {
      const age = time - s.at
      alarm.visible = warningAt(s.at, time)
      if (alarm.visible) crack.userData.crack(reduce ? 0 : age)
      root.visible = age < 1.38
      if (!root.visible) continue
      top.color.copy(color)
      if (age >= -warningLead) top.color.lerp(warning, reduce ? 0.75 : 0.72 + Math.sin(time * 21) * 0.19)
      root.position.y =
        s.y + (alarm.visible && !reduce ? 0.045 * Math.sin(time * 26) : 0) - (age > 0 ? 17 * age * age : 0)
      root.rotation.x = age > 0 ? age * 0.36 : 0
      if (s.y > 0)
        fade(
          materials,
          ribs.some((r, i) => sight[i + 4].y < 1 && obstructs(s, camera, { x: r.x, y: -1, z: r.z })) ||
            players.some((p) => obstructs(s, camera, p) || (p.y + 1.9 < s.y && inside(s, p.x, p.z, 0.37))),
        )
    }
    drawCovers(time, camera, players)
  }
}

export function mapView(scene: T.Object3D) {
  const maps = new Map<NewMapId, { group: T.Group; draw: ReturnType<typeof createMap> }>()
  let visible: T.Group | undefined
  return (id: MapId, time: number, reduce: boolean, camera: T.Vector3, players: Player[]) => {
    if (id === 'baustellendach') {
      if (visible) visible.visible = false
      visible = undefined
      return
    }
    let map = maps.get(id)
    if (!map) {
      const group = new T.Group()
      scene.add(group)
      map = { group, draw: createMap(id, group) }
      maps.set(id, map)
    }
    if (visible && visible !== map.group) visible.visible = false
    visible = map.group
    visible.visible = true
    map.draw(time, reduce, camera, players)
  }
}
