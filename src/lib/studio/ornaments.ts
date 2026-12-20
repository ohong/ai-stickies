import type { Charm, Shape, Pattern } from './themes'

type Context = CanvasRenderingContext2D
export type Inks = [string, string, string]
const TAU = Math.PI * 2

function burst(points: number, inner: number, w: number, h: number) {
  const path = new Path2D()
  for (let i = 0; i < 2 * points; i++) {
    const a = (Math.PI * i) / points
    const r = i % 2 ? inner : 1
    path.lineTo(Math.sin(a) * w * r, -Math.cos(a) * h * r)
  }
  path.closePath()
  return path
}

export function outline(shape: Shape) {
  const path = new Path2D()
  switch (shape) {
    case 'air':
      return path
    case 'heart':
      return new Path2D(
        'M0 138 C-15 135 -165 50 -154 -44 C-146 -125 -56 -156 0 -98 C56 -156 146 -125 154 -44 C165 50 15 135 0 138Z'
      )
    case 'oval':
      path.ellipse(0, 0, 149, 132, 0, 0, TAU)
      break
    case 'flower':
    case 'seal': {
      const count = shape === 'flower' ? 9 : 23
      const radius = shape === 'flower' ? 1.24 : 1.1
      path.moveTo(137, 0)
      for (let i = 0; i < count; i++) {
        const a = (TAU * (i + 0.5)) / count,
          b = (TAU * (i + 1)) / count
        path.quadraticCurveTo(
          137 * radius * Math.cos(a),
          123 * radius * Math.sin(a),
          137 * Math.cos(b),
          123 * Math.sin(b)
        )
      }
      break
    }
    case 'star':
      return burst(14, 0.79, 166, 141)
    case 'cloud':
      return new Path2D(
        'M-98 104C-174 110 -191 10 -141 -12C-165 -70 -96 -120 -61 -91C-24 -164 67 -133 76 -91C147 -105 168 -41 141 -14C201 27 152 109 100 96C73 139 18 129 0 109C-22 144 -93 140 -98 104Z'
      )
    case 'bubble':
      return new Path2D(
        'M-133 58Q-168 30 -145 -52Q-124 -130 5 -124Q161 -119 154 -11Q150 105 18 104L-72 141L-56 99Q-111 94 -133 58Z'
      )
    case 'ticket':
      return new Path2D(
        'M-136 -110H136Q153 -110 153 -93V-22A22 22 0 0 0 153 22V93Q153 110 136 110H-136Q-153 110 -153 93V22A22 22 0 0 0 -153 -22V-93Q-153 -110 -136 -110Z'
      )
    case 'stamp':
      path.moveTo(-140, -120)
      for (let x = -140; x < 140; x += 20) path.quadraticCurveTo(x + 10, -106, x + 20, -120)
      for (let y = -120; y < 120; y += 20) path.quadraticCurveTo(126, y + 10, 140, y + 20)
      for (let x = 140; x > -140; x -= 20) path.quadraticCurveTo(x - 10, 106, x - 20, 120)
      for (let y = 120; y > -120; y -= 20) path.quadraticCurveTo(-126, y - 10, -140, y - 20)
      break
    case 'arch':
      return new Path2D('M-133 122V-7C-133 -183 133 -183 133 -7V122Q133 132 123 132H-123Q-133 132 -133 122Z')
    case 'film':
      path.roundRect(-121, -131, 242, 262, 6)
      break
    case 'tag':
      return new Path2D('M-79 -120H125Q143 -120 143 -104V104Q143 120 125 120H-79L-159 18Q-174 0 -159 -18Z')
    case 'bow':
      return new Path2D(
        'M0 -80C-150 -206 -188 -84 -138 0C-190 78 -136 202 0 75C136 202 190 78 138 0C188 -84 150 -206 0 -80Z'
      )
    case 'wave':
      return new Path2D(
        'M-148 -83Q-137 -143 -55 -117T65 -119Q158 -148 149 -43L141 32Q160 150 54 122Q15 103 -66 123Q-171 149 -144 18Z'
      )
    case 'diamond':
      return new Path2D(
        'M-18 -134Q0 -146 18 -134L157 -18Q176 0 157 18L18 134Q0 146 -18 134L-157 18Q-176 0 -157 -18Z'
      )
    case 'box':
      path.roundRect(-144, -119, 288, 238, 29)
  }
  path.closePath()
  return path
}

export function dot(ctx: Context, x: number, y: number, radius: number, color: string) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, TAU)
  ctx.fillStyle = color
  ctx.fill()
}

function texture(ctx: Context, pattern: Pattern, inks: Inks, path: Path2D) {
  const [, ink, accent] = inks
  ctx.save()
  ctx.clip(path)
  ctx.fillStyle = ink
  ctx.strokeStyle = ink
  ctx.globalAlpha = 0.64
  switch (pattern) {
    case 'none':
      break
    case 'check':
    case 'tile':
      ctx.globalAlpha = pattern === 'check' ? 0.87 : 0.5
      for (let y = -6; y < 6; y++)
        for (let x = -7; x < 7; x++) {
          if (pattern === 'tile') ctx.strokeRect(x * 26, y * 26, 26, 26)
          else if ((x + y) % 2) ctx.fillRect(x * 26, y * 26, 26, 26)
        }
      break
    case 'dots':
    case 'star':
    case 'petals':
    case 'sprinkles':
    case 'grain': {
      const step = pattern === 'grain' ? 10 : 34
      ctx.globalAlpha = 0.88
      for (let i = 0; i * step < 340; i++)
        for (let j = 0; j * step < 320; j++) {
          const x = -176 + i * step + ((j % 2) * step) / 2,
            y = -158 + j * step
          const color = (i + j) % 3 === 0 ? accent : pattern === 'dots' ? ink : '#fff8e6'
          if (pattern === 'grain' || pattern === 'dots') dot(ctx, x, y, pattern === 'dots' ? 5 : 1.8, color)
          else {
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(Math.cos(i * j + 2 * i) * 2)
            ctx.fillStyle = color
            if (pattern === 'star') ctx.fill(burst(4, 0.32, 6, 9))
            if (pattern === 'petals') {
              for (let k = 0; k < 5; k++) {
                ctx.rotate(TAU / 5)
                dot(ctx, 0, -5, 3.5, color)
              }
              dot(ctx, 0, 0, 2, ink)
            }
            if (pattern === 'sprinkles') {
              ctx.beginPath()
              ctx.roundRect(-3, -8, 6, 16, 3)
              ctx.fill()
            }
            ctx.restore()
          }
        }
      break
    }
    case 'ribbon':
      for (let i = 0; i < 14; i++) {
        ctx.rotate(TAU / 14)
        ctx.fill(new Path2D('M0 0 Q-65 -77 0 -190 L55 -190 Q-35 -73 0 0Z'))
      }
      break
    case 'stripe':
    case 'plaid':
      ctx.globalAlpha = pattern === 'plaid' ? 0.48 : 0.7
      if (pattern === 'stripe') ctx.rotate(0.44)
      for (let i = -230; i < 230; i += 30) {
        ctx.fillRect(i, -230, 14, 460)
        if (pattern === 'plaid') ctx.fillRect(-180, i, 360, 14)
      }
      break
    case 'waves':
      ctx.lineWidth = 8
      for (let y = -165; y < 175; y += 20) {
        ctx.beginPath()
        ctx.moveTo(-180, y)
        for (let x = -180; x < 170; x += 60) {
          ctx.quadraticCurveTo(x + 15, y - 12, x + 30, y)
          ctx.quadraticCurveTo(x + 45, y + 12, x + 60, y)
        }
        ctx.stroke()
      }
      break
    case 'rings':
      ctx.lineWidth = 6
      for (let i = 1; i < 17; i++) {
        ctx.beginPath()
        ctx.arc(0, 0, i * 13, 0, TAU)
        ctx.stroke()
      }
      break
    case 'stitch':
    case 'double':
    case 'lace':
      ctx.scale(0.9, 0.9)
      ctx.strokeStyle = pattern === 'lace' ? '#fffdf4' : ink
      ctx.lineWidth = pattern === 'lace' ? 11 : 5
      ctx.lineCap = 'round'
      ctx.setLineDash(pattern === 'stitch' ? [10, 11] : pattern === 'lace' ? [1, 14] : [])
      ctx.stroke(path)
      ctx.scale(0.92, 0.92)
      ctx.lineWidth = 2
      ctx.stroke(path)
      break
  }
  ctx.restore()
}

export function frame(ctx: Context, shape: Shape, pattern: Pattern, inks: Inks) {
  const path = outline(shape)
  ctx.save()
  ctx.fillStyle = inks[0]
  ctx.lineJoin = 'round'
  ctx.lineWidth = 16
  ctx.strokeStyle = 'white'
  ctx.stroke(path)
  ctx.fill(path)
  texture(ctx, pattern, inks, path)
  if (shape === 'film') {
    ctx.fillStyle = '#fff9e9'
    ctx.fillRect(-110, -120, 220, 208)
    ctx.fillRect(-110, 92, 220, 29)
  } else if (shape === 'tag') {
    dot(ctx, -135, 0, 10, 'white')
    dot(ctx, -135, 0, 6, inks[1])
  } else if (shape === 'stamp') {
    ctx.strokeStyle = 'white'
    ctx.lineWidth = 4
    ctx.strokeRect(-121, -101, 242, 202)
  }
  ctx.restore()
}

const motifs: Partial<Record<Charm, string>> = {
  heart: 'M0 22 C-6 14 -33 2 -21 -15 Q-11 -27 0 -13 Q11 -27 21 -15 C33 2 6 14 0 22Z',
  bolt: 'M-4 -26L-20 4H-5L-13 27L22 -9H6L16 -26Z',
  moon: 'M9 -24A25 25 0 1 0 25 9 Q-10 15 9 -24Z',
  crown: 'M-20 15L-26 -15L-9 -5L0 -25L9 -5L26 -15L20 15Z',
  music: 'M-15 6V-15L17 -22V12A9 8 -20 1 1 10 6V-10L-8 -5V13A9 8 -20 1 1 -15 6Z',
  bow: 'M0 -5 Q-34 -36 -20 10Q-14 17 -3 5L-15 18L-7 23L0 6L7 23L15 18L3 5Q14 17 20 10Q34 -36 0 -5Z',
  drop: 'M0 -25Q-16 -5 -16 6A16 16 0 0 0 16 6Q16 -5 0 -25Z',
  leaf: 'M-18 19 Q-27 -19 19 -22 Q30 11 -18 19Z',
  fish: 'M-12 -5Q5 -26 25 0Q5 26 -12 5L-24 16V-16Z',
  wing: 'M25 16C19 -9 -6 -22 -24 -21Q-27 -11 -14 -7Q-26 -1 -7 5Q-15 20 25 16Z',
  cloud: 'M-15 13A10 10 0 0 1 -18 -7A16 16 0 0 1 12 -9A11 11 0 0 1 15 13Z',
  plane: 'M-23 -6L25 -22L6 24L-4 6L16 -14L-8 3Z',
  bone: 'M-11 -6A8 8 0 1 0 -22 0A8 8 0 1 0 -11 6L11 6A8 8 0 1 0 22 0A8 8 0 1 0 11 -6Z',
  pin: 'M0 25Q-19 7 -19 -5A19 19 0 0 1 19 -5Q19 7 0 25Z',
  tulip: 'M0 25V5Q-23 4 -18 -19L-7 -11L0 -23L7 -11L18 -19Q23 4 4 5V14Q10 4 18 9Q17 18 4 19V25Z',
  candy: 'M-13 -6A14 14 0 0 1 13 -6L26 -15V15L13 6A14 14 0 0 1 -13 6L-26 15V-15Z',
  flag: 'M-14 24V-23L24 -10L-9 3V24Z',
  apple: 'M0 -13Q22 -22 19 2Q14 26 0 20Q-14 26 -19 2Q-22 -22 0 -13Z',
  berry: 'M0 22Q-34 -4 -15 -15H15Q34 -4 0 22Z',
  cup: 'M-20 -13H10V-10Q32 -10 22 6Q18 11 9 10Q0 25 -14 15Q-21 12 -20 -13Z',
  balloon: 'M0 15C-28 3 -22 -23 0 -23C22 -23 28 3 0 15L6 21H-6Z',
  note: 'M-8 5V-25L16 -16V-6L-1 -12V13A11 10 -29 1 1 -8 5Z',
  ribbon: 'M-10 0L-19 27L-7 22L0 28L5 19L16 26L11 0Z',
  gift: 'M-20 18V-5H-24V-14H24V-5H20V18Z',
}

export function charm(ctx: Context, kind: Charm, x: number, y: number, size: number, turn: number, tint: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  ctx.scale(size / 50, size / 50)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const bright = '#ffcd28',
    red = '#f43c53',
    leaf = '#20866b'
  function fill(path: Path2D, color: string, border = 7) {
    ctx.strokeStyle = 'white'
    ctx.lineWidth = border
    if (border) ctx.stroke(path)
    ctx.fillStyle = color
    ctx.fill(path)
  }
  function disc(x: number, y: number, radius: number, color: string) {
    dot(ctx, x, y, radius + 3.5, 'white')
    dot(ctx, x, y, radius, color)
  }
  function line(path: string, color: string, thickness = 3) {
    ctx.strokeStyle = color
    ctx.lineWidth = thickness
    ctx.stroke(new Path2D(path))
  }
  const motif = motifs[kind]
  if (motif) {
    const color = ['apple', 'heart', 'berry', 'pin', 'balloon', 'tulip'].includes(kind)
      ? red
      : ['moon', 'crown', 'bolt'].includes(kind)
        ? bright
        : ['cloud', 'drop', 'plane', 'wing'].includes(kind)
          ? '#69b9ff'
          : kind === 'leaf'
            ? leaf
            : tint
    fill(new Path2D(motif), color)
  }
  switch (kind) {
    case 'star':
      fill(burst(5, 0.51, 24, 24), bright)
      break
    case 'shine':
      fill(burst(4, 0.36, 20, 26), bright)
      break
    case 'pin':
      dot(ctx, 0, -5, 8, 'white')
      break
    case 'fish':
      dot(ctx, 13, -2, 2.6, '#302540')
      break
    case 'leaf':
      line('M-19 20L7 -10M-8 7L-9 -5M-7 6L5 5', 'white', 2)
      break
    case 'apple':
      line('M0 -11Q-1 -24 9 -22', leaf, 5)
      line('M-10 -5L-10 -1', 'white', 4)
      break
    case 'berry':
      line('M-10 -15L-2 -10L1 -20L6 -10L11 -15', leaf, 5)
      for (const i of [-1, 0, 1]) dot(ctx, i * 9, 2 - Math.abs(i) * 6, 1.6, 'white')
      break
    case 'ribbon':
      disc(0, -6, 17, bright)
      ctx.translate(0, -6)
      fill(burst(5, 0.55, 11, 11), red, 0)
      break
    case 'orange':
      disc(0, 0, 20, '#ff9726')
      for (let i = 0; i < 8; i++) {
        ctx.rotate(TAU / 8)
        line('M0 0V-19', 'white', 2)
      }
      break
    case 'bubble':
      disc(-6, -7, 14, tint)
      disc(11, 11, 7, tint)
      disc(20, 22, 3, tint)
      break
    case 'chick':
      disc(0, 0, 21, bright)
      for (const i of [-1, 1]) dot(ctx, 9 * i, -2, 2.5, '#38251f')
      dot(ctx, 0, 5, 4, '#ff6f26')
      break
    case 'ice':
      fill(new Path2D('M-15 -4L0 26L15 -4Z'), '#d78741')
      disc(0, -9, 16, '#ff82ad')
      dot(ctx, 4, -24, 6, red)
      break
    case 'gift':
      line('M0 18V-14Q-16 -32 -14 -21Q-13 -12 0 -14Q13 -12 14 -21Q16 -32 0 -14M-20 -5H20', bright, 5)
      break
    case 'paw':
      disc(0, 9, 13, tint)
      for (let i = 0; i < 4; i++) disc(i * 12 - 18, Math.abs(1.5 - i) * 9 - 20, 5.7, tint)
      break
    case 'clover':
    case 'daisy': {
      const petals = kind === 'clover' ? 4 : 6
      for (let i = 0; i < petals; i++) {
        ctx.rotate(TAU / petals)
        disc(0, -13, 10, petals === 4 ? leaf : red)
      }
      dot(ctx, 0, 0, 8, bright)
      break
    }
    case 'cherry':
      line('M-14 8Q1 -8 4 -21Q1 -8 16 4', leaf, 4)
      disc(-12, 10, 10, red)
      disc(15, 6, 10, red)
      break
    case 'snow':
    case 'sun': {
      const snow = kind === 'snow'
      for (let i = 0; i < 8; i++) {
        ctx.rotate(TAU / 8)
        line(snow ? 'M0 0V-22M-6 -18L0 -12L6 -18' : 'M0 -19V-24', 'white', 9)
        line(snow ? 'M0 0V-22M-6 -18L0 -12L6 -18' : 'M0 -19V-24', snow ? '#68b9fa' : '#ff882b', 5)
      }
      if (!snow) disc(0, 0, 14, bright)
      break
    }
  }
  ctx.restore()
}
