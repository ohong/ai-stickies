/** bun scripts/compare-sticker-models.ts <cases directory>
 * Each case contains reference.png, runway.png and nano-banana-3.png from the same brief.
 */
import { mkdtemp, readdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomInt } from 'node:crypto'
import sharp from 'sharp'

const root = process.argv[2]
if (!root)
  throw new Error(
    'Pass a directory of matched cases. Each needs reference.png, runway.png and nano-banana-3.png.'
  )
const cases = (await readdir(root, { withFileTypes: true }))
  .filter((f) => f.isDirectory())
  .sort((a, b) => a.name.localeCompare(b.name))
if (!cases.length) throw new Error('No comparison cases found')
const output = await mkdtemp(path.join(tmpdir(), 'sticker-comparison-'))
const answerKey = []
const scorecard = [
  '# Sticker comparison',
  '',
  'Review the reference and both stickers at chat size. For each case choose A, B or tie for likeness, readable emotion and which sticker you would actually send.',
  '',
]
for (const [index, group] of cases.entries()) {
  const number = index + 1
  const models = ['runway', 'nano-banana-3']
  if (randomInt(2)) models.reverse()
  const images = []
  for (const [column, label] of ['reference', ...models].entries()) {
    const source = path.join(root, group.name, label + '.png')
    const stats = await sharp(source).stats()
    if (column)
      answerKey.push({
        case: number,
        sourceCase: group.name,
        choice: column === 1 ? 'A' : 'B',
        model: label,
        hasVisiblePixels: (stats.channels[3]?.max ?? 255) > 0,
        hasTransparency: !stats.isOpaque,
      })
    const preview = await sharp(source)
      .rotate()
      .resize(128, 128, { fit: 'contain', background: '#e8e6e3' })
      .flatten({ background: '#e8e6e3' })
      .png()
      .toBuffer()
    images.push({ input: preview, left: column * 144, top: 0 })
  }
  await sharp({
    create: { width: 416, height: 128, channels: 3, background: '#ffffff' },
  })
    .composite(images)
    .png()
    .toFile(path.join(output, number + '.png'))
  scorecard.push(
    `## Case ${number}`,
    '',
    `![Reference, A, B](${number}.png)`,
    '',
    'Likeness: ___   Emotion: ___   Would send: ___',
    ''
  )
}
await writeFile(path.join(output, 'review.md'), scorecard.join('\n'))
await writeFile(
  path.join(output, 'answer-key.json'),
  JSON.stringify(answerKey, null, 2)
)
console.log(output)
