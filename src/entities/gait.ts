import { MathUtils, Quaternion, Vector3 } from 'three'
import type { crew } from './crew'

type Rig = ReturnType<typeof crew>
type Limb = Rig['limbs'][number]
const { clamp, lerp } = MathUtils
const xAxis = new Vector3(1, 0, 0)
const zAxis = new Vector3(0, 0, 1)

// Phase is measured in steps, alternating feet. In contact the ankle travels
// back exactly as far as the root travels forward. Ease through the return
// with the same velocity at toe-off and touch-down.
export function stepForward(phase: number, stepLength: number) {
  const swing = clamp((phase - 0.68) / 1.32, 0, 1)
  return stepLength * (0.34 - phase + 2 * swing * swing * (3 - 2 * swing))
}

export function stepLift(phase: number) {
  const swing = clamp((phase - 0.68) / 1.32, 0, 1)
  return Math.sin(swing * Math.PI) ** 2 * (0.28 + 0.09 * Math.cos(swing * Math.PI))
}

// Solve in the runner's frame so hip roll, pitch and weight shifts don't
// tilt or lift a planted sole. Reuse scratch transforms across both legs.
export function legSolver({ hips, limbs }: Rig) {
  const { shin, shoe } = limbs[0]
  const upper = -shin.position.y
  const lower = shoe.position.length()
  const ankleOffset = Math.atan2(shoe.position.z, -shoe.position.y)
  const offset = new Vector3()
  const rotation = new Quaternion()
  const pitch = new Quaternion()
  return function plant(l: Limb, width: number, forward: number, lift: number, toe: number, blend: number) {
    offset.copy(l.leg.position).applyQuaternion(hips.quaternion).add(hips.position)
    const across = l.leg.position.x + width - offset.x
    const down = offset.y - 0.104 - lift
    const ahead = forward - offset.z
    const vertical = Math.hypot(down, across)
    const length = clamp(Math.hypot(vertical, ahead), 0.24, upper + lower - 0.002)
    const hipAngle = Math.acos(clamp((upper ** 2 + length ** 2 - lower ** 2) / (2 * upper * length), -1, 1))
    const knee = Math.acos(clamp((length ** 2 - upper ** 2 - lower ** 2) / (2 * upper * lower), -1, 1))
    const thigh = Math.atan2(-ahead, vertical) - hipAngle
    const roll = Math.atan2(across, down)
    rotation.setFromAxisAngle(zAxis, roll).multiply(pitch.setFromAxisAngle(xAxis, thigh))
    rotation.premultiply(pitch.copy(hips.quaternion).invert())
    l.leg.quaternion.slerp(rotation, blend)
    l.shin.rotation.x = lerp(l.shin.rotation.x, knee + ankleOffset, blend)
    rotation
      .setFromAxisAngle(xAxis, -thigh - knee - ankleOffset)
      .multiply(pitch.setFromAxisAngle(zAxis, -roll))
      .multiply(pitch.setFromAxisAngle(xAxis, toe))
    l.shoe.quaternion.slerp(rotation, blend)
  }
}

// Inverse solve in shoulder space, with an outward pole to keep the elbows apart.
export function armSolver({ body }: Rig) {
  const target = new Vector3(),
    pole = new Vector3(),
    along = new Vector3(),
    down = new Vector3(0, -1, 0)
  const rotation = new Quaternion()
  return (l: Limb, x: number, y: number, z: number, weight: number) => {
    body.worldToLocal(target.set(x, y, z)).sub(l.arm.position)
    const length = clamp(target.length(), 0.14, 0.67)
    target.normalize()
    pole.set(l.side * 0.7, -1, -0.38)
    pole.addScaledVector(target, -pole.dot(target)).normalize()
    const half = length * 0.5
    const bend = Math.sqrt(0.337 ** 2 - half ** 2)
    along.copy(target).multiplyScalar(half).addScaledVector(pole, bend).normalize()
    rotation.setFromUnitVectors(down, along)
    l.arm.quaternion.slerp(rotation, weight)
    along
      .copy(target)
      .multiplyScalar(half)
      .addScaledVector(pole, -bend)
      .normalize()
      .applyQuaternion(rotation.invert())
    l.elbow.quaternion.slerp(rotation.setFromUnitVectors(down, along), weight)
  }
}
