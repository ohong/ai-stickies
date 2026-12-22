import type { Words } from '@/src/lib/studio/themes'

interface ArtDirection {
  id: string
  label: Words
  instruction: string
}

export const featuredDirections: ArtDirection[] = [
  {
    id: 'mochi',
    label: ['Mochi cheeks', '麻糬臉', 'もちもちほっぺ'],
    instruction: 'Draw a squishy rice-cake mascot, wide soft cheeks, dot eyes, tiny limbs, a caramel outline and peach blush.',
  },
  {
    id: 'stamp',
    label: ['Tea shop stamp', '茶行印章', 'お茶屋のはんこ'],
    instruction: 'Use a hand-carved rubber stamp, chunky vermilion ink, cream shapes and a few dry chips along the silhouette.',
  },
  {
    id: 'deadpan',
    label: ['Deadpan diary', '厭世日記', '脱力日記'],
    instruction: 'Draw a dry diary cartoon in wobbly black marker. Keep the face tiny and restrained, the body language wildly exaggerated.',
  },
  {
    id: 'puppet',
    label: ['Shadow puppets', '皮影戲偶', '影絵人形'],
    instruction: 'Build a side-facing articulated paper puppet with dramatic bent joints, plum silhouettes, amber cutouts and brass pins.',
  },
  {
    id: 'arcade',
    label: ['Arcade action', '電玩必殺技', 'ゲームの必殺技'],
    instruction: 'Use bold arcade key art with exaggerated foreshortening, indigo shadows, a lemon rim light and one sharp speed arc.',
  },
  {
    id: 'milk',
    label: ['Retro milk carton', '復古牛奶盒', 'レトロ牛乳パック'],
    instruction: 'Draw a vintage dairy mascot with rounded navy outlines, cream and strawberry spot colors and an oversized button nose.',
  },
  {
    id: 'brush',
    label: ['One brush line', '一筆畫', 'ひと筆描き'],
    instruction: 'Use a single sweeping tapered charcoal contour, large open shapes, expressive ink-dot eyes and one red cheek mark.',
  },
  {
    id: 'bento',
    label: ['Bento buddies', '便當小夥伴', 'お弁当キャラ'],
    instruction: 'Shape a small edible character from rice, seaweed cutouts, omelet ribbons and carrot cheeks, with a clear face and pose.',
  },
]

export const artDirections: ArtDirection[] = [
  ...featuredDirections,
  {
    id: 'plush',
    label: ['Plush toy', '絨毛玩偶', 'ぬいぐるみ'],
    instruction: 'Sew a tiny plush toy with soft fleece, visible seams, embroidered eyes and a rounded stuffed silhouette.',
  },
  {
    id: 'clay',
    label: ['Clay model', '黏土公仔', 'ねんど人形'],
    instruction: 'Sculpt an expressive stop-motion clay puppet with miniature hand-pressed shapes, matte surfaces and tiny fingerprints.',
  },
  {
    id: 'crochet',
    label: ['Crochet', '毛線編織', 'あみぐるみ'],
    instruction: 'Make a crocheted yarn doll with legible loops, contrasting stitched facial details and a chunky yarn silhouette.',
  },
  {
    id: 'vinyl',
    label: ['Vinyl figure', '搪膠公仔', 'ソフビ'],
    instruction: 'Design a smooth vinyl collectible with rounded forms, glossy accents and simple painted features.',
  },
  {
    id: 'felt',
    label: ['Felt appliqué', '不織布', 'フェルト'],
    instruction: 'Build a flat felt appliqué with fuzzy fabric edges, overlapping pieces and bold blanket stitching.',
  },
  {
    id: 'balloon',
    label: ['Balloon art', '氣球造型', 'バルーンアート'],
    instruction: 'Sculpt the character from shiny twisted balloon forms with bright reflections and readable facial features.',
  },
  {
    id: 'watercolor',
    label: ['Watercolor', '水彩', '水彩'],
    instruction: 'Use warm watercolor washes with dry-brush edges inside a delicate sepia pencil silhouette.',
  },
  { id: 'crayon', label: ['Crayon', '蠟筆', 'クレヨン'], instruction: 'Draw with thick, broken wax crayon strokes, lively scribbled fills and warm primary colors.' },
  {
    id: 'ink',
    label: ['Ink wash', '水墨', '墨絵'],
    instruction: 'Use flowing black sumi brushwork with dry-brush texture, restrained grayscale washes and one vermilion accent.',
  },
  {
    id: 'pencil',
    label: ['Colored pencil', '色鉛筆', '色えんぴつ'],
    instruction: 'Use subtle colored pencil hatching, layered blush and visible colored pencil strokes with a dark hand-drawn contour.',
  },
  {
    id: 'storybook',
    label: ['Storybook', '繪本', '絵本'],
    instruction: 'Paint a nostalgic storybook character with velvety gouache, restrained earth colors and a warm hand-painted expression.',
  },
  {
    id: 'pastel',
    label: ['Oil pastel', '粉彩', 'オイルパステル'],
    instruction: 'Use broad oil pastels, chalky lemon and lilac highlights, and heavy navy contours.',
  },
  {
    id: 'manga',
    label: ['Manga ink', '漫畫網點', 'マンガ'],
    instruction: 'Draw a high contrast comic in black manga inks, with screentone dots and sharp expressive eyebrows.',
  },
  {
    id: 'retro',
    label: ['Retro anime', '復古動畫', 'レトロアニメ'],
    instruction: 'Paint an original retro animation cel in a limited palette with clean ink contours, crisp two-tone shading and bright eye catchlights.',
  },
  {
    id: 'pixel',
    label: ['Pixel art', '像素風', 'ドット絵'],
    instruction: 'Create a charming 16-bit sprite, deliberate stair-step edges, a controlled 12-color palette and graphic expressions.',
  },
  {
    id: 'pop',
    label: ['Pop art', '普普風', 'ポップアート'],
    instruction: 'Use bold spot inks, cyan shadows, red highlights and large comic halftone dots with a punchy expression.',
  },
  {
    id: 'riso',
    label: ['Risograph', '孔版印刷', 'リソグラフ'],
    instruction: 'Use a fluorescent coral and deep blue risograph print with subtle grain and slight ink misregistration.',
  },
  {
    id: 'woodblock',
    label: ['Woodblock print', '木刻版畫', '木版画'],
    instruction: 'Create a traditional woodblock print with carved tapered lines, indigo and persimmon inks and broad flat fills.',
  },
  {
    id: 'origami',
    label: ['Origami', '摺紙', '折り紙'],
    instruction: 'Fold the character from colored origami paper with clean triangular planes and fine crease highlights.',
  },
  {
    id: 'mosaic',
    label: ['Stained glass', '彩繪玻璃', 'ステンドグラス'],
    instruction: 'Arrange jewel-toned stained glass facets, divided by clear dark lead lines, around an expressive readable face.',
  },
  {
    id: 'enamel',
    label: ['Enamel pin', '琺瑯徽章', 'ピンバッジ'],
    instruction: 'Design a collectible enamel pin with raised golden metal contours and glossy colored enamel wells.',
  },
  {
    id: 'icing',
    label: ['Iced cookie', '糖霜餅乾', 'アイシングクッキー'],
    instruction: 'Decorate a sugar cookie with puffed royal icing and precise piped expression details. Let a narrow baked edge show.',
  },
  {
    id: 'jelly',
    label: ['Jelly candy', '果凍軟糖', 'グミ'],
    instruction: 'Turn the subject into a glossy jelly sweet, using translucent fruit colors and generous white highlights.',
  },
  {
    id: 'doodle',
    label: ['Notebook doodle', '手帳塗鴉', '手帳の落書き'],
    instruction: 'Draw with a lively black felt-tip pen, rough contours, two spot colors and spontaneous tiny motion marks.',
  },
]
