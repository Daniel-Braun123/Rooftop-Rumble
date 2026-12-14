import { waterLevel } from './rounds'
import * as T from 'three'
import { createSeededRandom } from '../utils/random'
import { cube, joint } from './solid'
import type { MapId } from './maps'

type District = MapId | 'terrasse'
const gold = '#ffc65c',
  ink = '#1c3045',
  blue = '#415573',
  light = '#91abb8',
  rail = '#526780'
const steel = new T.MeshLambertMaterial()
const glow = new T.MeshBasicMaterial()
const round = new T.CylinderGeometry(0.5, 0.5, 1, 14)
const rock = new T.DodecahedronGeometry(0.55, 0)
const cone = new T.CylinderGeometry(0.06, 0.5, 1, 12)

// Batch rigid repeating parts by geometry and shader. Moving assemblies have their own local batch.
export function kit(parent: T.Object3D) {
  const buckets = new Map<T.BufferGeometry, Map<T.Material, { matrix: T.Matrix4; color: T.Color }[]>>()
  const o = new T.Object3D()
  function part(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    shape: T.BufferGeometry = cube,
    mat: T.Material = steel,
    axis = 'z',
  ) {
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    o.rotation.set(axis === 'x' ? angle : 0, axis === 'y' ? angle : 0, axis === 'z' ? angle : 0)
    o.updateMatrix()
    if (!buckets.has(shape)) buckets.set(shape, new Map())
    const sets = buckets.get(shape)!
    if (!sets.has(mat)) sets.set(mat, [])
    sets.get(mat)!.push({ matrix: o.matrix.clone(), color: new T.Color(c) })
  }
  function lamp(c: string, x: number, y: number, z: number, w: number, h: number, d: number) {
    part(c, x, y, z, w, h, d, 0, cube, glow)
  }
  function finish() {
    for (const [shape, sets] of buckets)
      for (const [mat, items] of sets) {
        const mesh = new T.InstancedMesh(shape, mat, items.length)
        items.forEach(({ matrix, color }, i) => {
          mesh.setMatrixAt(i, matrix)
          mesh.setColorAt(i, color)
        })
        mesh.receiveShadow = false
        parent.add(mesh)
      }
    buckets.clear()
  }
  return { part, lamp, finish }
}

function sunset(scene: T.Scene) {
  const dome = new T.Mesh(
    new T.SphereGeometry(240, 36, 22),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
 void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 dir;
 void main(){
 vec3 n=normalize(dir);float h=max(0.,n.y);
 float d=distance(n,normalize(vec3(-.14,.12,-1.)));
 vec3 sky=mix(vec3(1.,.32,.19),vec3(.055,.185,.42),smoothstep(.0,.32,h));
 sky=mix(sky,vec3(.014,.047,.18),smoothstep(.28,.65,h));
 float v=n.y*140.+sin(8.*n.x)+.55*sin(n.x*21.);
 float cloud=smoothstep(.72,.96,sin(v)*.75+.28*sin(v*1.85+1.6)+.19*cos(n.x*31.));
 sky=mix(sky,vec3(.96,.275,.25),cloud*.48*smoothstep(.03,.16,h));
 sky+=vec3(1.,.45,.12)*exp(-d*7.)+vec3(1.,.9,.55)*(1.-smoothstep(.047,.049,d));
 gl_FragColor=vec4(sky,1.);
 #include <colorspace_fragment>
 }`,
    }),
  )
  scene.add(dome)
  scene.fog = new T.FogExp2(0x9d8da8, 0.011)
  return dome
}

function crane(g: T.Group, x: number, z: number, base: number, c: string, gantry = false) {
  const { part: b, lamp, finish } = kit(g)
  const size = gantry ? 16 : 12
  const legs = gantry ? [-6, 6] : [0]
  for (const dx of legs) {
    for (const i of [-0.64, 0.64])
      for (const j of [-0.64, 0.64]) b(c, x + dx + i, base - 15, z + j, 0.16, 30, 0.16)
    for (let i = 0; i < 20; i++) {
      const y = base - i * 1.5
      for (const a of [-0.64, 0.64]) {
        b(c, x + dx, y - 0.75, z + a, 0.115, 1.92, 0.1, i % 2 ? 0.7 : -0.7)
        b(c, x + dx + a, y - 0.75, z, 0.1, 1.92, 0.115, i % 2 ? 0.7 : -0.7, cube, steel, 'x')
      }
      b(c, x + dx, y, z, 1.46, 0.11, 1.46)
    }
  }
  for (const y of [0, 1.1]) for (const j of [-0.52, 0.52]) b(c, x, base + y, z + j, size * 2, 0.14, 0.12)
  for (let i = -size; i < size; i++)
    for (const dz of [-0.52, 0.52])
      b(c, x + i + 0.5, base + 0.5, z + dz, 0.12, 1.48, 0.1, i % 2 ? 0.74 : -0.74)
  b(ink, x - 1, base - 0.68, z, 2, 1.43, 1.52)
  lamp(gold, x - 1, base - 0.55, z + 0.78, 1.65, 0.72, 0.05)
  b(c, x - 1, base - 1.34, z, 2.24, 0.24, 1.62)
  if (!gantry) {
    b(c, x, base + 2.6, z, 0.4, 4, 0.46)
    for (const i of [-1, 1]) b(ink, x + i * 5, base + 2.77, z, 0.055, 10.6, 0.07, i * 1.24)
    b(rail, x - 10, base + 0.56, z, 3, 1.2, 1.7)
  }
  for (const i of [-1, 1]) lamp('#ff542d', x + size * i, base + 1.25, z, 0.21, 0.23, 0.21)
  for (const i of [4, 4.35]) b(ink, x + i, base - 2.45, z, 0.05, 5, 0.05)
  b(c, x + 4.18, base - 5, z, 0.74, 0.54, 0.56)
  finish()
}

export function harbour(scene: T.Scene) {
  const sky = sunset(scene)
  const mist = scene.fog as T.FogExp2
  const random = createSeededRandom(17091)
  const far = joint(scene),
    mid = joint(scene),
    fine = joint(mid)
  const skyline = kit(far),
    blocks = kit(mid),
    detail = kit(fine)
  const palette = ['#253b58', '#354768', '#455372', '#334865', '#3e516b', '#575473']
  const pick = () => palette[Math.floor(random() * palette.length)]
  for (let i = 0; i < 42; i++) {
    const a = i * 2.4
    skyline.part(
      '#3e5069',
      Math.cos(a) * 138,
      -25,
      Math.sin(a) * 138,
      50,
      48 + random() * 43,
      52,
      a,
      rock,
      steel,
      'y',
    )
  }
  for (let i = -10; i <= 10; i++)
    for (let row = 0; row < 3; row++) {
      const x = i * 10 + random() * 5,
        z = -56 - row * 18 - random() * 6
      const y = random() ** 2 * 26 + row * 2 - 6 - (Math.abs(x) < 11 ? 12 : 0)
      const w = 4 + random() * 5
      skyline.part(pick(), x, y - 30, z, w, 60, 8)
      skyline.part(blue, x, y + 0.6, z, w * 0.7, 1.2, 6)
      if (i % 3 === 0) {
        skyline.part(ink, x, y + 3, z, 0.21, 5, 0.21)
        skyline.lamp('#ff6e4b', x, y + 5.6, z, 0.33, 0.32, 0.33)
      }
      for (let j = 0; j < 12; j++)
        if (random() > 0.39)
          skyline.lamp(
            random() > 0.7 ? gold : '#8c98ab',
            x,
            y - j * 2.15 - 0.6,
            z + 4.02,
            w * 0.76,
            0.16,
            0.03,
          )
    }
  skyline.finish()
  function tower(x: number, z: number, w: number, d: number, top: number) {
    const b = blocks.part,
      f = detail.part
    const c = pick()
    b(c, x, top / 2 - 18, z, w, 36 + top, d)
    b(ink, x, top - 0.24, z, w + 0.5, 0.4, d + 0.5)
    b(rail, x, top, z, w + 0.24, 0.15, d + 0.24)
    b(blue, x - w * 0.15, top + 0.87, z - d * 0.22, w * 0.47, 1.8, d * 0.39)
    b(ink, x - w * 0.15, top + 1.82, z - d * 0.22, w * 0.5, 0.14, d * 0.41)
    for (const s of [-1, 1]) {
      b(c, x + s * w * 0.5, top + 0.15, z, 0.17, 0.5, d)
      b(c, x, top + 0.15, z + s * d * 0.5, w, 0.5, 0.17)
      b(rail, x + s * w * 0.43, top / 2 - 18, z + d / 2, 0.27, 36 + top, 0.17)
    }
    for (let floor = 1; floor * 2.5 < top + 34; floor++) {
      const y = top - floor * 2.5 + 0.5
      b(ink, x, y, z, w + 0.06, 1.25, d + 0.06)
      for (let j = -2; j <= 2; j++) {
        const color =
          random() < 0.26 ? (random() < 0.65 ? '#ffa551' : '#ffdf95') : random() > 0.5 ? '#384d68' : '#506783'
        const windows = floor % 2 ? detail : blocks
        windows.lamp(color, x + j * w * 0.155, y, z + d / 2 + 0.055, w * 0.126, 0.8, 0.05)
        windows.lamp(
          random() > 0.64 ? color : '#314664',
          x - Math.sign(x) * (w / 2 + 0.055),
          y,
          z + j * d * 0.17,
          0.05,
          0.79,
          d * 0.13,
        )
      }
    }
    for (let k = 0; k < 2; k++) {
      const dx = x + w * 0.23,
        dz = z + d * (k * 0.28 - 0.1)
      f('#738798', dx, top + 0.49, dz, 2, 0.9, 1.95)
      f(ink, dx, top + 0.96, dz, 1.5, 0.07, 1.5, 0, round)
      for (let j = -3; j <= 3; j++) f(rail, dx + j * 0.2, top + 1, dz, 0.06, 0.05, 1.32)
    }
    if (random() > 0.48) {
      const a = x - 2,
        v = z + 1.7
      for (const i of [-1, 1]) f(ink, a + i, top + 1, v, 0.15, 2, 0.18)
      b('#814d3c', a, top + 2.9, v, 2.7, 2.95, 2.7, 0, round)
      for (const off of [-1.1, 0.9]) b(ink, a, top + 2.9 + off, v, 2.81, 0.18, 2.81, 0, round)
      b(rail, a, top + 4.82, v, 3, 1, 3, 0, cone)
    }
  }
  for (const s of [-1, 1]) {
    for (const i of [0, 1, 2, 3]) {
      tower(s * (20 + random() * 5), 12 - i * 13, 8 + random() * 3, 10, i === 2 ? -6 : -10 - random() * 10)
      tower(s * 37, 16 - i * 17, 13, 12, random() * 24 - 13)
    }
    tower(s * 13, -43, 12, 10, s === 1 ? 7 : -1)
    tower(s * 28, -46, 11, 14, random() * 14)
  }
  tower(-10, -29, 10, 9, -14)
  tower(7, -32, 10, 8, -11)
  blocks.finish()
  detail.finish()
  const street = joint(scene)
  const { part: b, lamp, finish } = kit(street)
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const y = i * 0.35 - 11,
        x = 14 * sx
      b('#5d7189', x, y, i * 0.38 - 11, 2, 0.22, 0.39)
      b(ink, x + sx * 0.92, y + 0.54, i * 0.38 - 11, 0.07, 1.12, 0.08)
      b(rail, x + sx * 0.92, y + 1.09, i * 0.38 - 11, 0.09, 0.078, 0.55, -0.74, cube, steel, 'x')
    }
  }
  b('#26394d', 0, -32, 0, 92, 1, 80)
  for (const axis of [-1, 1]) {
    const line = axis * 14
    b('#162337', line, -31.44, 0, 7, 0.1, 70)
    b('#192639', 0, -31.42, line, 76, 0.1, 7)
    for (let i = -34; i < 35; i += 3) {
      b('#8991a1', line, -31.35, i, 0.09, 0.04, 1.45)
      b('#8991a1', i, -31.34, line, 1.45, 0.04, 0.09)
      if (i % 2 === 0) {
        b(ink, line + 3, -29.65, i, 0.1, 3.8, 0.1)
        lamp(gold, line + 3, -27.65, i, 0.33, 0.33, 0.33)
      }
    }
    for (let i = 0; i < 8; i++) b(light, line - 2.8 + 0.8 * i, -31.31, -18, 0.41, 0.035, 1.6)
  }
  for (let i = 0; i < 34; i++) {
    const x = random() * 18 - 9,
      z = random() * 18 - 9
    b(random() > 0.5 ? '#76483c' : blue, x, -30.75, z, 1.4, 1.6, 3)
  }
  // Elevated railway behind the arena
  b(ink, 0, -12.6, -21, 84, 1.28, 3.25)
  for (const z of [-20, -22]) b(light, 0, -11.89, z, 84, 0.18, 0.16)
  for (let x = -42; x < 44; x += 7) {
    b(blue, x, -22, -21, 1.25, 19, 1.75)
    b(rail, x, -14, -21, 2.5, 1, 3.15)
  }
  finish()
  const boulevard = joint(street)
  const road = kit(boulevard)
  for (const x of [-14, 14]) {
    road.part('#26364d', x, -15.3, -11, 5, 0.3, 29)
    for (const side of [-1, 1]) road.part(rail, x + side * 2.35, -14.94, -11, 0.14, 0.53, 29)
    for (let i = 0; i < 11; i++) road.part('#b0a694', x, -15.11, -24 + i * 2.55, 0.12, 0.03, 1.3)
  }
  road.finish()
  const train = joint(street)
  const metro = kit(train)
  for (let i = -2; i <= 2; i++) {
    const dx = i * 6.6
    metro.part('#cb7751', dx, 1, 0, 6.35, 2.25, 2.3)
    metro.part(light, dx, 2.16, 0, 6.2, 0.23, 2.21)
    metro.part(ink, dx, 1.2, 1.16, 6.31, 1, 0.05)
    for (let j = -2; j <= 2; j++) metro.lamp('#ffcf89', dx + j * 1.14, 1.25, 1.2, 0.94, 0.68, 0.045)
  }
  metro.finish()
  const cars = Array.from({ length: 16 }, (_, i) => {
    const car = joint(street),
      k = kit(car)
    k.part([blue, '#a85e42', '#daae68', light][i % 4], 0, 0.44, 0, 1.36, 0.71, 2.92)
    k.part(ink, 0, 0.94, 0, 1.2, 0.49, 1.63)
    for (const x of [-0.44, 0.44]) {
      k.lamp('#ffdeb0', x, 0.48, 1.48, 0.32, 0.22, 0.07)
      k.lamp('#fa473a', x, 0.48, -1.48, 0.32, 0.22, 0.07)
    }
    k.finish()
    car.rotation.y = ((i % 4) * Math.PI) / 2
    return car
  })
  const water = new T.Mesh(
    new T.PlaneGeometry(185, 160, 150, 140),
    new T.MeshStandardMaterial({ color: '#206080', roughness: 0.36, metalness: 0.26, flatShading: true }),
  )
  water.rotation.x = -Math.PI / 2
  const clock = { value: 0 }
  water.material.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = clock
    shader.vertexShader =
      'uniform float seconds;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
 transformed.z+=.11*sin(position.x*1.7+seconds*1.3+sin(position.y))+.09*cos(position.y*2.4-seconds);`,
      )
  }
  scene.add(water)
  const ship = joint(scene)
  const hull = kit(ship)
  hull.part('#843c36', 0, 0.52, 0, 16, 1.24, 4.6)
  hull.part(ink, 0, 1.29, 0, 16.3, 0.81, 4.72)
  hull.part(light, -5.7, 2.89, 0, 3.7, 2.76, 4.05)
  hull.part(blue, -5.7, 4.4, 0, 3.96, 0.28, 4.21)
  hull.lamp(gold, -5.7, 3.84, 2.05, 3.33, 0.42, 0.09)
  hull.part(ink, -6.5, 5, 0, 0.19, 4, 0.19)
  for (let i = 0; i < 3; i++)
    for (const j of [-1, 1])
      hull.part([blue, '#ce6944', '#dab24e'][i], i * 3.48 - 1.66, 2.46, j * 1.12, 3.31, 1.57, 2.11)
  hull.finish()

  const districts = new Map<District, (t: number) => void>()
  function build(id: District) {
    const root = joint(scene),
      props = kit(root),
      b = props.part,
      l = props.lamp
    const motion: ((t: number) => void)[] = []
    if (id === 'terrasse' || id === 'baustellendach') {
      crane(
        root,
        id === 'terrasse' ? 8 : 17,
        id === 'terrasse' ? -32 : -14,
        id === 'terrasse' ? 8 : 1,
        '#e39727',
      )
      for (let y = -30; y < -6; y += 3.8) {
        b(blue, 0, y, 0, 14, 0.39, 14)
        for (const x of [-6.6, 0, 6.6]) for (const z of [-6.6, 6.6]) b(ink, x, y + 1.9, z, 0.54, 3.8, 0.54)
        l(gold, 0, y - 0.3, 7, 5, 0.09, 0.1)
      }
      const x = id === 'terrasse' ? -10 : -17,
        z = id === 'terrasse' ? -18 : -6
      if (id === 'terrasse') {
        b(blue, x, -8, z - 3, 5, 26, 4)
        for (let i = -14; i < 6; i += 2) l('#ffae60', x, i, z - 0.96, 4.75, 0.22, 0.12)
        for (const s of [-1, 1]) b(ink, x + s * 1.36, -6, z, 0.24, 23, 0.18)
      }
      const lift = joint(root, x, 0, z),
        cage = kit(lift)
      cage.part('#db6d2d', 0, 0, 0, 2.45, 2.55, 1.74)
      cage.part(ink, 0, 0.31, 0, 2.51, 1.25, 1.82)
      cage.lamp('#ffce74', 0, 0.28, 0.93, 2.3, 0.88, 0.05)
      for (let i = -1; i <= 1; i++) cage.part(ink, i * 0.61, 0.28, 0.98, 0.08, 1, 0.055)
      cage.finish()
      motion.push((t) => (lift.position.y = -4 + Math.sin(t * 0.35) * 7))
    }
    if (id === 'terrasse') {
      const surface = new T.Mesh(cube, new T.MeshStandardMaterial({ color: '#424e61', roughness: 0.96 }))
      surface.position.set(0, -0.35, 3)
      surface.scale.set(19, 0.68, 15)
      surface.receiveShadow = true
      root.add(surface)
      for (const x of [-3.6, 3.6]) {
        for (let i = 0; i < 9; i++)
          b(
            i % 2 ? '#e39342' : ink,
            x,
            0.004,
            1.94 + (i - 4) * 0.26,
            0.24,
            0.012,
            0.22,
            0.35,
            cube,
            steel,
            'y',
          )
        for (let j = 0; j < 4; j++) b(rail, x, 0.005, j - 1.6, 0.037, 0.014, 0.89)
      }
      for (let i = -9; i < 10; i++) {
        b(ink, i, -0.003, 0, 0.021, 0.01, 9)
        b('#d18a45', i, 0.012, -3, 0.58, 0.018, 0.21, 0.48, cube, steel, 'y')
      }
      for (let i = -9; i <= 9; i += 1.5) b(ink, i, 0.49, -4, 0.07, 1.05, 0.07)
      for (const y of [0.34, 0.94]) b(rail, 0, y, -4, 19, 0.075, 0.075)
      l('#ff863a', 0, 0.99, -4, 19, 0.043, 0.08)
      for (let i = -4; i < 11; i++) b(ink, 0, 0.001, i, 19, 0.01, 0.025)
    }
    if (id === 'werft') {
      const bridge = joint(root)
      crane(bridge, 0, 0, 2, '#d76824', true)
      motion.push((t) => bridge.position.set(6 + 3 * Math.sin(t * 0.22), 0, -15))
      for (const x of [-17, 17]) {
        b(blue, x, -10, 0, 7, 4, 36)
        for (let i = -16; i < 18; i += 4) b(rail, x, -7.7, i, 7, 0.8, 2.5, 0.14, cube, steel, 'x')
      }
      for (const x of [-6, 6]) b(rail, x, -5, -16, 0.24, 0.21, 9)
      for (const side of [-1, 1]) {
        const x = side * 17
        b('#774532', x, -8.5, 0, 7, 4, 36)
        for (let j = 0; j < 8; j++) {
          const z = j * 4.4 - 16
          for (const s of [-1, 1]) {
            b('#617082', x, -5.88, z + s, 6.91, 0.17, 2.44, -s * 0.44, cube, steel, 'x')
            b(ink, x, -5.77, z + s, 4.4, 0.15, 1.3, -s * 0.44, cube, steel, 'x')
            l('#d8ad67', x, -5.68, z + s, 3.85, 0.13, 0.8)
          }
        }
        for (let j = -16; j <= 16; j += 3) b(ink, x, -5.26, j, 0.33, 1.8, 0.33, 0, round)
        b(ink, x - side * 4.1, -7, 0, 1, 1, 36)
        for (const z of [-8, -3, 2, 7]) l(gold, x - side * 4.1, -6.47, z, 0.57, 0.07, 1.24)
      }
      b('#623e43', -12, -9, -5, 3.4, 3.4, 17)
      b(ink, -12, -7.15, -5, 3.85, 0.54, 17.2)
      b('#8c5144', -12, -6.65, -5, 3.36, 0.62, 16)
      for (let j = -11; j < 3; j += 2) b(blue, -12, -6.25, j, 2.76, 0.34, 1.7)
      b(light, -12, -5.75, -10, 2.43, 1.72, 3.6)
      b(ink, -12, -4.73, -10, 2.7, 0.3, 3.8)
    }
    if (id === 'parkdeck') {
      for (let y = -28; y < -6; y += 4) {
        b(blue, 0, y, 0, 17, 0.46, 13)
        l('#48b3b0', 0, y, 6.54, 16, 0.14, 0.09)
        for (const x of [-8, 8]) for (const z of [-6, 0, 6]) b(ink, x, y + 2, z, 0.49, 4, 0.6)
      }
      for (const x of [-13, 13]) {
        b(ink, x, -8, 0, 2.6, 17, 4)
        for (let y = -16; y <= 0; y += 3) l('#48e4dc', x, y, 0, 2.68, 0.22, 4.08)
      }
    }
    if (id === 'frachtkai' || id === 'werft') {
      crane(root, -20, -24, 5, '#be603e', true)
      for (const sign of [-1, 1]) {
        const x = sign * 6
        if (id === 'frachtkai') {
          b('#364355', x, -4, 0, 7.88, 6.85, 19.92)
          for (let z = -9; z < 10; z += 3) {
            b(ink, sign * 2, -2.5, z, 0.55, 2.75, 0.84)
            b(ink, sign * 9.68, -0.46, z, 0.44, 0.88, 0.44, 0, round)
            b(rail, sign * 9.68, -0.11, z, 0.58, 0.15, 0.58, 0, round)
          }
        }
        if (id === 'frachtkai') b(blue, sign * 17, -6, -2, 7, 3, 28)
        if (id === 'frachtkai')
          for (let j = 0; j < 8; j++) {
            const z = j * 3.1 - 13
            for (let k = 0; k < 1 + (j % 3); k++) {
              const y = -3.48 + k * 2.16
              b(['#984d3a', '#345772', '#367978', '#b48240'][(j + k) % 4], sign * 17, y, z, 5.6, 2.07, 2.7)
              for (let i = -5; i <= 5; i++) b(ink, sign * 17 + i * 0.48, y + 1.05, z, 0.079, 0.04, 2.5)
            }
          }
      }
    }
    if (id === 'radar') {
      for (let i = 0; i < 40; i++) {
        const a = i * 2.4,
          r = 4 + random() * 10
        b(
          pick(),
          Math.cos(a) * r,
          -21 - r * 0.47,
          Math.sin(a) * r,
          5 + random() * 6,
          34,
          8,
          a,
          rock,
          steel,
          'y',
        )
      }
      const dish = joint(root, -11.5, 0.35, -6)
      b(ink, -11.5, -8, -6, 1.3, 17, 1.3, 0, round)
      const bowl = new T.Mesh(
        new T.LatheGeometry(
          [0, 0.6, 1.3, 2, 2.7, 3.3].map((r) => new T.Vector2(r, r * r * 0.104)),
          32,
        ),
        new T.MeshStandardMaterial({ color: '#b8bed2', side: T.DoubleSide }),
      )
      bowl.rotation.x = 0.71
      const lip = new T.Mesh(
        new T.TorusGeometry(3.3, 0.09, 6, 40),
        new T.MeshStandardMaterial({ color: '#deddef' }),
      )
      lip.rotation.x = Math.PI / 2
      lip.position.y = 1.13
      bowl.add(lip)
      const ribs = new T.Mesh(
        new T.TorusGeometry(2.42, 0.041, 6, 40),
        new T.MeshBasicMaterial({ color: '#967be4' }),
      )
      ribs.rotation.x = Math.PI / 2
      ribs.position.y = 0.66
      bowl.add(ribs)
      dish.add(bowl)
      const dishFrame = kit(bowl)
      for (const s of [-1, 1]) dishFrame.part(ink, s * 1.4, 2.08, 0, 0.08, 3.55, 0.08, s * 0.95)
      dishFrame.part(rail, 0, 3.14, 0, 0.48, 0.69, 0.48, 0, round)
      dishFrame.lamp('#d89eff', 0, 3.58, 0, 0.29, 0.29, 0.29)
      dishFrame.finish()
      motion.push((t) => (dish.rotation.y = t * 0.38))
      for (const x of [11, 14]) {
        b(rail, x, -6, -7, 0.34, 22, 0.34)
        for (const s of [-1, 1]) b(ink, x + 1.7 * s, -4, -7, 0.05, 18, 0.05, s * 0.19)
        for (let y = -6; y < 6; y += 2) l('#d29aff', x, y, -7, 0.43, 0.24, 0.43)
      }
    }
    props.finish()
    return { root, move: (t: number) => motion.forEach((f) => f(t)) }
  }
  let current: T.Group | undefined, last: District | undefined
  return (id: District, t: number, low: boolean, cam: T.Camera) => {
    if (last !== id) {
      if (current) current.visible = false
      if (!districts.has(id)) {
        const { root, move } = build(id)
        districts.set(id, (time) => {
          current = root
          root.visible = true
          move(time)
        })
      }
      last = id
    }
    districts.get(id)!(t)
    sky.position.copy(cam.position)
    const menu = id === 'terrasse'
    mist.color.setHex(menu ? 0xba8791 : 0x5474a0)
    mist.density = menu ? 0.016 : 0.0105
    const dock = id === 'frachtkai' || id === 'werft'
    street.visible = !dock && id !== 'radar'
    mid.position.y = id === 'radar' ? -25 : dock ? -4 : 0
    fine.visible = !low
    water.position.y = id === 'frachtkai' ? waterLevel : id === 'werft' ? -10 : -33
    clock.value = t
    ship.position.set(((t * 1.55 + 46) % 94) - 47, water.position.y, id === 'werft' ? -25 : -20)
    ship.visible = dock
    train.position.set(((t * 7 + 54) % 112) - 56, -11.74, -21)
    cars.forEach((car, i) => {
      const a = car.rotation.y,
        r = ((t * (4.4 + (i % 3)) + i * 17) % 64) - 32
      const lane = (i % 8 < 4 ? 14 : -14) + 1.4 * (i % 4 < 2 ? 1 : -1)
      if (i < 4) {
        car.rotation.y = (i % 2) * Math.PI
        car.position.set(
          (i < 2 ? -14 : 14) + (i % 2 ? 1 : -1),
          -15.15,
          (((t * 4.65 + i * 7) % 28) - 14) * (i % 2 ? -1 : 1) - 11,
        )
        return
      }
      car.position.set(i % 2 ? r * Math.sin(a) : lane, -31.34, i % 2 ? lane : r * Math.cos(a))
    })
  }
}
