import * as T from 'three'
import { bake, cube, joint, orb, profile, solid } from '../game/solid'
import { helmetMaterial, jacketMaterial, sleeveMaterial } from './fabrics'

// Profiles run from hem to collar. The wider rings break the silhouette into fabric folds.
const shell = profile(
  [
    [-0.5, 0],
    [-0.5, 0.36],
    [-0.44, 0.44],
    [-0.33, 0.43],
    [-0.26, 0.49],
    [-0.1, 0.46],
    [0.11, 0.49],
    [0.3, 0.53],
    [0.39, 0.5],
    [0.46, 0.38],
    [0.5, 0.23],
    [0.5, 0],
  ],
  24,
)
const cargo = profile([
  [-0.5, 0],
  [-0.5, 0.31],
  [-0.42, 0.4],
  [-0.3, 0.39],
  [-0.2, 0.49],
  [0.0, 0.44],
  [0.26, 0.53],
  [0.46, 0.48],
  [0.5, 0.38],
  [0.5, 0],
])
const band = profile([
  [-0.5, 0],
  [-0.5, 0.49],
  [0.5, 0.5],
  [0.5, 0],
])
const helmet = profile(
  [
    [-0.5, 0],
    [-0.46, 0.32],
    [-0.32, 0.44],
    [0.02, 0.51],
    [0.23, 0.48],
    [0.41, 0.34],
    [0.49, 0.14],
    [0.5, 0],
  ],
  20,
)
// Different cuts keep the same skeleton, contact targets and fabric UVs.
const bomber = profile(
  [
    [-0.5, 0],
    [-0.5, 0.36],
    [-0.43, 0.41],
    [-0.39, 0.51],
    [-0.25, 0.567],
    [0.05, 0.59],
    [0.28, 0.56],
    [0.4, 0.51],
    [0.48, 0.35],
    [0.5, 0],
  ],
  24,
)
const gilet = profile(
  [
    [-0.5, 0],
    [-0.5, 0.54],
    [-0.42, 0.545],
    [-0.36, 0.51],
    [-0.12, 0.46],
    [0.06, 0.47],
    [0.34, 0.53],
    [0.43, 0.5],
    [0.5, 0.3],
    [0.5, 0],
  ],
  24,
)
const padded = profile(
  [
    [-0.5, 0],
    [-0.49, 0.38],
    [-0.32, 0.52],
    [-0.18, 0.5],
    [-0.11, 0.45],
    [0.03, 0.54],
    [0.28, 0.56],
    [0.44, 0.48],
    [0.5, 0.32],
    [0.5, 0],
  ],
  20,
)
const aero = helmet.clone()
const vertices = aero.attributes.position
for (let i = 0; i < vertices.count; i++) {
  const rear = Math.max(0, -vertices.getZ(i) * 2)
  vertices.setXYZ(
    i,
    vertices.getX(i) * (0.94 - rear * 0.21),
    vertices.getY(i) + 0.08 * rear,
    vertices.getZ(i) - 0.41 * rear ** 2,
  )
}
aero.computeVertexNormals()
const ink = '#17212f',
  pants = '#253243',
  seam = '#485260',
  sole = '#e9e4ce'
const outfits = [
  { main: '#13998f', light: '#57e3d1', shade: '#0d5c61', width: 0.69 },
  { main: '#ec591c', light: '#ffad55', shade: '#9c361f', width: 0.78 },
  { main: '#eae3c9', light: '#fff3df', shade: '#9b9b93', width: 0.72 },
  { main: '#914db6', light: '#dc96e7', shade: '#542e76', width: 0.65 },
]

// Use physical height for the artwork, including the closely spaced folds at the hem.
for (const shape of [shell, helmet, bomber, padded, gilet, aero]) {
  const { position, uv } = shape.attributes
  for (let i = 0; i < uv.count; i++) uv.setY(i, position.getY(i) + 0.5)
}

export function crew(scene: T.Scene, id: number) {
  const { main, light, shade, width } = outfits[id]
  const root = joint(scene),
    hips = joint(root, 0, 0.98),
    body = joint(hips, 0, 0.04)
  root.scale.setScalar(1.24)
  solid(hips, shell, pants, 0, -0.045, 0, 0.57, 0.26, 0.38)
  const jacket = new T.Mesh(
    id === 1 ? bomber : id === 3 ? gilet : shell,
    jacketMaterial(id, main, light, shade),
  )
  jacket.scale.set(id === 3 ? 0.6 : width, id === 3 ? 0.92 : 0.69, id === 1 ? 0.64 : id === 3 ? 0.45 : 0.49)
  jacket.position.y = id === 3 ? 0.215 : 0.33
  jacket.castShadow = jacket.receiveShadow = true
  body.add(jacket)
  solid(body, band, shade, 0, 0.033, 0, width * 0.79, 0.09, 0.39)
  solid(body, band, ink, 0, 0.64, 0, 0.39, 0.13, 0.34)
  const gear = joint(body),
    antenna = joint(gear)
  if (id === 0) {
    // A continuous woven strap from the lower back over the right shoulder.
    const strap = new T.CatmullRomCurve3(
      [
        [-0.23, 0.14, -0.16],
        [-0.02, 0.37, -0.24],
        [0.24, 0.57, -0.15],
        [0.235, 0.66, 0],
        [0.18, 0.59, 0.19],
        [0, 0.37, 0.242],
        [-0.245, 0.14, 0.16],
        [-0.28, 0.1, 0],
        [-0.23, 0.14, -0.16],
      ].map((p) => new T.Vector3(...p)),
    )
    solid(body, new T.TubeGeometry(strap, 40, 0.036, 7), ink, 0, 0, 0, 1, 1, 1)
    solid(body, cube, sole, 0.134, 0.527, 0.217, 0.092, 0.057, 0.024).rotation.z = -0.65
    gear.position.set(-0.05, 0.31, -0.246)
    solid(gear, cargo, ink, 0, 0, 0, 0.54, 0.27, 0.198)
    solid(gear, shell, shade, 0, 0.024, -0.065, 0.47, 0.167, 0.112)
    solid(gear, cube, light, 0, 0.057, -0.123, 0.351, 0.023, 0.014)
    solid(gear, cube, sole, -0.13, 0.027, -0.139, 0.036, 0.079, 0.023)
  } else if (id === 1) {
    solid(body, band, shade, 0, 0.608, 0, 0.66, 0.159, 0.59)
    solid(body, band, light, 0, 0.678, 0, 0.65, 0.044, 0.58)
    solid(body, band, ink, 0, 0.005, 0, 0.695, 0.095, 0.48)
  } else if (id === 2) {
    solid(body, shell, main, 0, 0.56, -0.1, 0.79, 0.43, 0.69).rotation.x = 0.26
  } else {
    solid(body, band, shade, 0, -0.209, 0, 0.651, 0.073, 0.496)
    gear.position.set(0, 0.35, -0.303)
    solid(gear, cube, ink, 0, 0, 0, 0.428, 0.557, 0.228)
    solid(gear, band, shade, 0, 0.268, 0, 0.47, 0.102, 0.31)
    solid(gear, cube, main, 0, -0.042, -0.13, 0.376, 0.361, 0.092)
    for (const x of [-0.174, 0.174]) solid(gear, cube, light, x, 0.037, -0.136, 0.04, 0.464, 0.065)
    for (let i = 0; i < 4; i++) solid(gear, cube, ink, 0, 0.06 - i * 0.055, -0.184, 0.21, 0.028, 0.022)
    solid(gear, cube, '#9bffe6', -0.028, 0.213, -0.124, 0.168, 0.049, 0.034)
    antenna.position.set(0.147, 0.303, -0.048)
    solid(antenna, band, ink, 0, 0.174, 0, 0.047, 0.36, 0.047)
    solid(antenna, orb, light, 0, 0.354, 0, 0.079, 0.092, 0.079)
  }
  const head = joint(body, 0, 0.79, 0.025)
  head.scale.setScalar(id === 1 ? 0.97 : 0.93)
  const hood = joint(head)
  if (id === 2) {
    // Open front with a recessed lining. The visor remains visible through the annulus.
    const cowl = profile(
      [
        [-0.415, 0],
        [-0.39, 0.15],
        [-0.295, 0.29],
        [-0.163, 0.353],
        [-0.04, 0.362],
        [0.09, 0.336],
        [0.147, 0.294],
        [0.166, 0.257],
        [0.124, 0.225],
        [0.015, 0.202],
      ],
      32,
    )
    solid(hood, cowl, main, 0, 0.036, 0, 1, 1, 1.025).rotation.x = Math.PI / 2
    solid(hood, new T.TorusGeometry(0.258, 0.046, 10, 36), light, 0, 0.026, 0.153, 1, 1.02, 1)
    solid(hood, new T.TorusGeometry(0.222, 0.025, 8, 32), ink, 0, 0.026, 0.154, 1, 1.02, 1)
    for (const side of [-1, 1]) solid(hood, orb, shade, 0.19 * side, -0.17, 0.166, 0.064, 0.118, 0.071)
  }
  const mask = new T.Mesh(id === 0 ? aero : helmet, helmetMaterial(id, light))
  mask.scale.set(id === 1 ? 0.46 : 0.43, 0.455, 0.48)
  mask.castShadow = mask.receiveShadow = true
  if (id === 2) mask.position.set(0, 0.032, 0.066)
  head.add(mask)
  if (id === 1) solid(head, orb, '#352926', 0, -0.1, -0.22, 0.13, 0.31, 0.16).rotation.x = 0.56
  if (id === 3) {
    solid(head, orb, ink, 0, 0.13, -0.215, 0.23, 0.22, 0.21)
    solid(head, band, light, 0, 0.11, -0.18, 0.16, 0.065, 0.14)
  }
  for (const side of [-1, 1]) solid(head, orb, light, side * 0.212, -0.018, 0.003, 0.052, 0.128, 0.13)
  const sleeve = id === 3 ? ink : main
  const armband = sleeveMaterial(id, sleeve, id < 2 ? sole : id === 2 ? ink : light)
  const limbs = [-1, 1].map((side) => {
    const leg = joint(hips, side * (id === 1 ? 0.172 : 0.153), 0)
    solid(leg, cargo, pants, 0, -0.23, -0.025, 0.32, 0.52, 0.36)
    const pocket = solid(leg, shell, id === 3 ? shade : seam, side * 0.126, -0.275, 0, 0.102, 0.18, 0.21)
    pocket.rotation.x = 0.1
    solid(leg, shell, ink, side * 0.14, -0.217, 0, 0.078, 0.052, 0.205)
    const shin = joint(leg, 0, -0.475)
    solid(shin, cargo, ink, 0, -0.18, 0, 0.266, 0.43, 0.28)
    solid(shin, band, seam, 0, -0.34, 0, 0.215, 0.052, 0.23)
    const shoe = joint(shin, 0, -0.382, 0.023)
    solid(shoe, band, '#505862', 0, -0.083, 0.063, 0.247, 0.032, 0.44)
    solid(shoe, band, sole, 0, -0.052, 0.063, 0.25, 0.04, 0.44)
    solid(shoe, orb, id === 1 ? '#dfad91' : '#b5c3bb', 0, -0.018, 0.051, 0.252, 0.17, 0.417).rotation.x = 0.12
    solid(shoe, orb, id === 2 ? ink : shade, 0, 0.027, -0.04, 0.225, 0.16, 0.21)
    solid(shoe, cube, ink, side * 0.107, -0.004, 0.068, 0.015, 0.034, 0.13).rotation.x = -0.24
    for (const z of [0.034, 0.075, 0.116]) solid(shoe, cube, sole, 0, 0.068 - z * 0.18, z, 0.13, 0.013, 0.013)
    const arm = joint(body, side * width * (id === 1 ? 0.5 : 0.46), 0.535, 0)
    solid(
      arm,
      orb,
      id === 2 ? ink : sleeve,
      0,
      -0.025,
      0,
      id === 1 ? 0.46 : 0.288,
      id === 1 ? 0.4 : 0.3,
      id === 1 ? 0.466 : 0.32,
    )
    const upperSleeve = new T.Mesh(id === 1 ? padded : shell, armband)
    upperSleeve.scale.set(id === 1 ? 0.428 : 0.279, id === 1 ? 0.41 : 0.35, id === 1 ? 0.432 : 0.29)
    upperSleeve.position.y = -0.175
    upperSleeve.castShadow = upperSleeve.receiveShadow = true
    arm.add(upperSleeve)
    const elbow = joint(arm, 0, -0.337)
    solid(elbow, shell, sleeve, 0, -0.123, 0.013, 0.222, 0.29, 0.238)
    solid(elbow, band, id === 2 ? shade : light, 0, -0.235, 0, 0.219, 0.086, 0.235)
    solid(elbow, orb, ink, 0, -0.334, 0.018, 0.206, 0.226, 0.215)
    solid(elbow, orb, seam, -side * 0.089, -0.317, 0.078, 0.077, 0.125, 0.094)
    const hand = joint(elbow, 0, -0.343, 0.073)
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.043
      solid(hand, orb, '#293849', x, -0.052, 0.029, 0.048, 0.118, 0.074)
      solid(hand, band, id === 2 ? sole : light, x, -0.057, 0.029, 0.044, 0.014, 0.072)
    }
    solid(arm, orb, sleeve, 0, -0.315, 0, 0.227, 0.2, 0.24)
    solid(leg, orb, pants, 0, -0.446, 0, 0.263, 0.2, 0.27)
    return { hand, side, leg, shin, shoe, arm, elbow }
  })
  // Each bone stays independently poseable while all tailoring on it renders together.
  const bones: T.Group[] = []
  root.traverse((o) => {
    if (o instanceof T.Group) bones.push(o)
  })
  bones.forEach((bone) => bake(bone, true))
  return { root, hips, body, head, limbs, gear, antenna, hood }
}
