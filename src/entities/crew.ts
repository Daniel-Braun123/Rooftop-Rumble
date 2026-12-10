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
for (const shape of [shell, helmet]) {
  const { position, uv } = shape.attributes
  for (let i = 0; i < uv.count; i++) uv.setY(i, position.getY(i) + 0.5)
}

export function crew(scene: T.Scene, id: number) {
  const { main, light, shade, width } = outfits[id]
  const root = joint(scene),
    hips = joint(root, 0, 0.98),
    body = joint(hips, 0, 0.04)
  root.scale.setScalar(1.24)
  const jacket = new T.Mesh(shell, jacketMaterial(id, main, light, shade))
  jacket.scale.set(width, 0.69, 0.49)
  jacket.position.y = 0.33
  jacket.castShadow = jacket.receiveShadow = true
  body.add(jacket)
  solid(body, band, shade, 0, 0.033, 0, width * 0.79, 0.09, 0.39)
  solid(body, band, ink, 0, 0.64, 0, 0.39, 0.13, 0.34)
  if (id === 0 || id === 3) {
    // Cross-body bag on Mika, a longer quilted gilet and radio pack on Lou.
    solid(
      body,
      shell,
      id === 0 ? ink : main,
      -0.035,
      0.32,
      -0.24,
      id === 0 ? 0.37 : 0.5,
      id === 0 ? 0.23 : 0.53,
      0.19,
    ).rotation.z = id === 0 ? -0.38 : -0.08
    solid(body, cube, light, -0.02, 0.34, -0.324, 0.23, 0.033, 0.015).rotation.z = id === 0 ? -0.38 : -0.08
  }
  const hood = id === 2 || id === 0
  if (hood)
    solid(
      body,
      shell,
      id === 2 ? light : shade,
      0,
      0.6,
      -0.11,
      0.59,
      id === 2 ? 0.37 : 0.26,
      0.5,
    ).rotation.x = 0.32
  const head = joint(body, 0, 0.79, 0.025)
  head.scale.setScalar(0.85)
  if (id === 2) solid(head, helmet, main, 0, 0.025, -0.085, 0.48, 0.47, 0.45)
  const mask = new T.Mesh(helmet, helmetMaterial(light))
  mask.scale.set(0.42, 0.455, 0.46)
  mask.castShadow = mask.receiveShadow = true
  head.add(mask)
  if (id === 1) solid(head, orb, '#352926', 0, -0.1, -0.22, 0.13, 0.31, 0.16).rotation.x = 0.56
  if (id === 3) {
    solid(head, orb, ink, 0, 0.13, -0.215, 0.23, 0.22, 0.21)
    solid(head, band, light, 0, 0.11, -0.18, 0.16, 0.065, 0.14)
  }
  for (const side of [-1, 1]) solid(head, orb, shade, side * 0.206, -0.018, 0.003, 0.035, 0.115, 0.11)
  const sleeve = id === 3 ? ink : main
  const armband = sleeveMaterial(id, sleeve, id < 2 ? sole : id === 2 ? ink : shade)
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
    const arm = joint(body, side * width * 0.45, 0.535, 0)
    solid(arm, orb, id === 2 ? ink : sleeve, 0, -0.025, 0, id === 1 ? 0.32 : 0.288, 0.28, 0.32)
    const upperSleeve = new T.Mesh(shell, armband)
    upperSleeve.scale.set(0.279, 0.35, 0.29)
    upperSleeve.position.y = -0.175
    upperSleeve.castShadow = upperSleeve.receiveShadow = true
    arm.add(upperSleeve)
    const elbow = joint(arm, 0, -0.337)
    solid(elbow, shell, sleeve, 0, -0.123, 0.013, 0.222, 0.29, 0.238)
    solid(elbow, band, shade, 0, -0.248, 0, 0.177, 0.085, 0.2)
    solid(elbow, orb, ink, 0, -0.32, 0.018, 0.174, 0.207, 0.185)
    solid(elbow, orb, seam, -side * 0.079, -0.307, 0.073, 0.064, 0.115, 0.084)
    return { side, leg, shin, shoe, arm, elbow }
  })
  // Each bone stays independently poseable while all tailoring on it renders together.
  const bones: T.Group[] = []
  root.traverse((o) => {
    if (o instanceof T.Group) bones.push(o)
  })
  bones.forEach((bone) => bake(bone, true))
  return { root, hips, body, head, limbs }
}
