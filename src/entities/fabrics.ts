import * as T from 'three'
import { createSeededRandom } from '../utils/random'

type Point = [number, number]
function panel(b: CanvasRenderingContext2D, color: string, points: Point[]) {
  b.fillStyle = color
  b.beginPath()
  points.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y)))
  b.closePath()
  b.fill()
}
function stitch(b: CanvasRenderingContext2D, color: string, width: number, points: Point[]) {
  b.strokeStyle = color
  b.lineWidth = width
  b.lineJoin = 'round'
  b.beginPath()
  points.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y)))
  b.stroke()
}
function paintedSurface(b: CanvasRenderingContext2D, roughness: number, metalness: number) {
  const map = new T.CanvasTexture(b.canvas)
  map.wrapS = T.RepeatWrapping
  map.offset.x = 0.5
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.MeshStandardMaterial({ map, roughness, metalness })
}
function clothCanvas() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 384
  return c.getContext('2d')!
}

export function jacketMaterial(id: number, main: string, light: string, shade: string) {
  const b = clothCanvas(),
    rand = createSeededRandom(511 + id)
  const ink = '#1c2933',
    seam = '#1c29337a'
  b.fillStyle = main
  b.fillRect(0, 0, 512, 384)
  // The unwrapped front is centred on the zip. Both sides of the rear seam meet at x=0.
  for (const s of [-1, 1]) {
    const x = (v: number) => 256 + s * v
    panel(b, shade, [
      [x(82), 0],
      [x(158), 0],
      [x(135), 130],
      [x(131), 247],
      [x(161), 374],
      [x(98), 374],
      [x(78), 270],
      [x(94), 130],
    ])
    stitch(b, seam, 3, [
      [x(7), 32],
      [x(56), 82],
      [x(97), 88],
      [x(141), 57],
    ])
    stitch(b, '#ffffff45', 1.5, [
      [x(9), 34],
      [x(55), 85],
      [x(99), 90],
    ])
    if (id === 1) {
      panel(b, '#913c2a', [
        [x(17), 125],
        [x(79), 117],
        [x(74), 182],
        [x(19), 190],
      ])
      panel(b, main, [
        [x(18), 130],
        [x(76), 123],
        [x(68), 151],
        [x(23), 156],
      ])
    }
    if (id === 3)
      for (let y = 105; y < 310; y += 44) {
        stitch(b, shade, 4, [
          [x(7), y + 9],
          [x(76), y - 6],
          [x(115), y - 29],
        ])
        stitch(b, '#ffffff36', 2, [
          [x(12), y + 12],
          [x(73), y - 3],
          [x(114), y - 25],
        ])
      }
    // Long inset hand pockets, black rubber pulls and a line of top stitching.
    stitch(b, shade, 9, [
      [x(68), 223],
      [x(35), 292],
    ])
    stitch(b, ink, 3.8, [
      [x(69), 222],
      [x(36), 294],
    ])
    stitch(b, light, 2, [
      [x(65), 227],
      [x(60), 241],
    ])
  }
  if (id === 0) {
    for (const offset of [0, 512, -512]) {
      panel(b, ink, [
        [145 + offset, 315],
        [160 + offset, 339],
        [325 + offset, 25],
        [308 + offset, 21],
      ])
      panel(b, light, [
        [145 + offset, 310],
        [148 + offset, 316],
        [310 + offset, 23],
        [305 + offset, 20],
      ])
      panel(b, light, [
        [offset - 85, 48],
        [offset - 63, 39],
        [offset + 80, 304],
        [offset + 65, 301],
      ])
    }
  } else if (id === 2) {
    panel(b, ink, [
      [0, 38],
      [76, 43],
      [172, 71],
      [263, 105],
      [350, 58],
      [418, 39],
      [512, 38],
      [512, 114],
      [407, 112],
      [340, 136],
      [270, 151],
      [165, 114],
      [73, 105],
      [0, 114],
    ])
  } else if (id === 3) {
    for (const x of [198, 310])
      stitch(b, light, 3, [
        [x, 42],
        [x - 8, 161],
        [x - 2, 223],
      ])
  }
  // The hem, woven zip tape, teeth and cloth compression wrap around the model.
  b.fillStyle = shade
  b.fillRect(0, 333, 512, 51)
  for (let y = 338; y < 384; y += 7) {
    b.fillStyle = '#19232c36'
    b.fillRect(0, y, 512, 2)
  }
  b.fillStyle = ink
  b.fillRect(253, 17, 6, 320)
  for (let y = 19; y < 328; y += 4) {
    b.fillStyle = '#d5cec084'
    b.fillRect(y % 8 ? 254 : 256, y, 2, 2)
  }
  b.fillStyle = '#cad2c8'
  b.fillRect(253, 69, 6, 13)
  for (let i = 0; i < 36; i++) {
    const x = rand() * 512,
      y = 195 + rand() * 138,
      length = 8 + rand() * 39
    stitch(b, '#17233723', 1 + rand() * 2, [
      [x, y],
      [x + length * 0.55, y + 3],
      [x + length, y - 4],
    ])
  }
  for (let i = 0; i < 13000; i++) {
    b.fillStyle = i % 2 ? '#eff4ee12' : '#12263615'
    b.fillRect(rand() * 512, rand() * 384, 1 + rand() * 2, 1)
  }
  b.fillStyle = id === 2 ? ink : '#eff0d6'
  b.font = 'bold 14px monospace'
  b.textAlign = 'center'
  b.fillText(['M', 'J', 'B', 'L'][id], 292, 165)
  return paintedSurface(b, 0.9, 0.03)
}

export function helmetMaterial(id: number, accent: string) {
  const b = clothCanvas(),
    dark = '#121c29'
  b.fillStyle = '#263442'
  b.fillRect(0, 0, 512, 384)
  for (const s of [-1, 1]) {
    const x = 256 + s * 48
    panel(b, '#1c2734', [
      [x, 0],
      [x + s * 28, 0],
      [x + s * 82, 135],
      [x + s * 57, 146],
    ])
  }
  // Carry the sleeve markings over the crown, visible from the roof camera.
  for (const shift of id === 1 ? [-33, 33] : [0]) {
    const width = id === 1 ? 19 : 32
    const lean = id === 0 ? 44 : id === 3 ? -34 : 0
    const x = 256 + shift
    panel(b, accent, [
      [x - width + lean, 0],
      [x + width + lean, 0],
      [x + width * 0.75, 96],
      [x, 116],
      [x - width * 0.75, 96],
    ])
    for (const back of [0, 512]) {
      panel(b, accent, [
        [back + shift - width - lean, 0],
        [back + shift + width - lean, 0],
        [back + shift + width * 0.7, 136],
        [back + shift - width * 0.7, 136],
      ])
    }
  }
  panel(b, dark, [
    [132, 137],
    [195, 119],
    [256, 115],
    [318, 119],
    [380, 137],
    [359, 205],
    [293, 232],
    [256, 239],
    [218, 231],
    [155, 207],
  ])
  const visor = b.createLinearGradient(0, 126, 0, 227)
  visor.addColorStop(0, '#9cc4d5')
  visor.addColorStop(0.24, '#47708a')
  visor.addColorStop(0.48, '#192d40')
  visor.addColorStop(1, '#0c1826')
  b.fillStyle = visor
  b.beginPath()
  b.moveTo(143, 141)
  b.quadraticCurveTo(256, 108, 369, 141)
  b.lineTo(352, 201)
  b.quadraticCurveTo(256, 252, 159, 201)
  b.closePath()
  b.fill()
  stitch(b, '#d6f9f2d9', 7, [
    [162, 140],
    [197, 132],
    [230, 130],
  ])
  panel(b, '#d7e5df35', [
    [178, 138],
    [192, 136],
    [173, 193],
    [163, 186],
  ])
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const x = 256 + s * (52 + 9 * i)
      stitch(b, '#0b1420', 4, [
        [x, 248 + i * 2],
        [x + s * 13, 265 + i * 2],
      ])
    }
  b.fillStyle = accent
  for (const x of [0, 466]) b.fillRect(x, 182, 46, 22)
  return paintedSurface(b, 0.39, 0.18)
}

export function sleeveMaterial(id: number, base: string, stripe: string) {
  const b = clothCanvas()
  b.fillStyle = base
  b.fillRect(0, 0, 512, 384)
  const bands = id === 1 ? [155, 223] : [182]
  for (const centre of bands) {
    const height = id === 1 ? 29 : 46
    const top: Point[] = [],
      bottom: Point[] = []
    for (let x = 0; x <= 512; x += 8) {
      const y = centre + (id === 0 ? 54 : 9) * Math.cos((x * Math.PI) / 256)
      top.push([x, y])
      bottom.push([x, y + height])
    }
    panel(b, stripe, [...top, ...bottom.reverse()])
    stitch(b, '#26303954', 2, top)
  }
  stitch(b, '#23324355', 3, [
    [123, 18],
    [132, 109],
    [110, 243],
    [119, 369],
  ])
  return paintedSurface(b, 0.9, 0.03)
}
