import type { Translate } from '@/src/lib/locale'

export type Words = [string, string, string]
export const families = {
  reactions: ['Reactions', '心情', 'リアクション'],
  prints: ['Print shop', '印刷風', 'ポスター'],
  love: ['Love', '愛心', 'ラブ'],
  pop: ['Pop', '普普風', 'ポップ'],
  cafe: ['Café', '咖啡廳', 'カフェ'],
  garden: ['Garden', '花園', '花と緑'],
  pets: ['Pets', '毛小孩', 'ペット'],
  travel: ['Travel', '旅行', '旅'],
  party: ['Party', '慶祝', 'お祝い'],
  sky: ['Sky', '天空', '空'],
  paper: ['Paper', '紙膠帶', '手帳'],
  retro: ['Retro', '復古', 'レトロ'],
  seasons: ['Seasons', '四季', '四季'],
  chat: ['Chat', '聊天', 'トーク'],
} satisfies Record<string, Words>

export const palettes = {
  cherry: ['#ffb3bd', '#d9233f', '#fff0ac'],
  berry: ['#cf214e', '#ff819f', '#fff4d7'],
  soda: ['#1448be', '#77dce5', '#ffec54'],
  peach: ['#ff8558', '#f03327', '#fff1a2'],
  matcha: ['#c4df72', '#14785c', '#fff3ac'],
  violet: ['#beadff', '#503fc4', '#fff590'],
  butter: ['#ffdc58', '#ec5335', '#ffffec'],
  lagoon: ['#69e2db', '#145cb1', '#fff199'],
  cocoa: ['#f6dca8', '#945326', '#f67363'],
  denim: ['#698be2', '#243d7d', '#ffdc77'],
  rose: ['#ffc1d9', '#9c2760', '#f5496e'],
  marine: ['#183761', '#3288ae', '#fff4ca'],
  melon: ['#9bdec3', '#168169', '#ff5842'],
  plum: ['#603d96', '#db82e6', '#ffeb84'],
  cloud: ['#fff2d7', '#fc9373', '#3e86b8'],
  ink: ['#312345', '#67528c', '#ffcf2f'],
} satisfies Record<string, [string, string, string]>

export type Family = keyof typeof families
export type Palette = keyof typeof palettes
export type Shape =
  'air' | 'heart' | 'oval' | 'flower' | 'cloud' | 'seal' | 'star' | 'box' | 'bubble' | 'ticket' | 'stamp' | 'arch' | 'film' | 'tag' | 'bow' | 'wave' | 'diamond'
export type Pattern =
  'none' | 'check' | 'dots' | 'stripe' | 'ribbon' | 'star' | 'waves' | 'plaid' | 'stitch' | 'double' | 'grain' | 'sprinkles' | 'rings' | 'lace' | 'tile' | 'petals'
export type Charm =
  | 'heart'
  | 'shine'
  | 'star'
  | 'bolt'
  | 'daisy'
  | 'paw'
  | 'cherry'
  | 'leaf'
  | 'sun'
  | 'moon'
  | 'snow'
  | 'crown'
  | 'balloon'
  | 'music'
  | 'bow'
  | 'drop'
  | 'fish'
  | 'wing'
  | 'berry'
  | 'note'
  | 'clover'
  | 'cloud'
  | 'plane'
  | 'bubble'
  | 'cup'
  | 'orange'
  | 'bone'
  | 'apple'
  | 'pin'
  | 'tulip'
  | 'chick'
  | 'ice'
  | 'candy'
  | 'flag'
  | 'gift'
  | 'ribbon'

export type Lettering = 'arch' | 'banner' | 'headline' | 'trail' | 'pass' | 'photo' | 'shout' | 'bubble'

export interface Theme {
  id: string
  family: Family
  title: Words
  shape: Shape
  pattern: Pattern
  charm: Charm
  palette: Palette
  tilt: number
  lettering?: Lettering
  prompt?: Words
}
type Design = [string, string, string, Shape, Pattern, Charm, Palette, number, Lettering?, Words?]

const designs: Record<Family, Design[]> = {
  reactions: [
    ['Big feelings', '太驚訝', 'びっくり', 'air', 'none', 'bolt', 'butter', -7, 'shout', ['WHOA!', '哇！', 'えっ！']],
    ['Bear hug', '抱緊緊', 'ぎゅっと', 'air', 'none', 'heart', 'rose', 4, 'arch', ['Hugs!', '抱抱！', 'ぎゅっ！']],
    ['In a hurry', '趕路中', 'ダッシュ', 'air', 'none', 'wing', 'soda', -8, 'trail', ['Coming!', '馬上到！', '今行く！']],
    ['Gold medal', '金牌', '金メダル', 'seal', 'double', 'ribbon', 'butter', 6, 'banner', ['Bravo!', '超棒！', 'すごい！']],
    ['Daydream', '白日夢', 'うたた寝', 'cloud', 'star', 'moon', 'violet', -5, 'arch', ['Zzz…', '想睡了', 'ねむい…']],
    ['Psst', '悄悄話', 'ひそひそ', 'air', 'none', 'cherry', 'cherry', 7, 'bubble', ['Hey!', '欸欸！', 'ねえねえ']],
    ['Superfan', '應援團', '応援団', 'air', 'none', 'star', 'denim', 6, 'shout', ['Go go!', '加油！', 'ファイト！']],
    ['Giggles', '笑翻了', '大笑い', 'air', 'none', 'music', 'melon', 5, 'trail', ['Haha!', '哈哈哈！', 'あはは！']],
  ],
  prints: [
    ['Sunday special', '週日特餐', '日曜ランチ', 'box', 'check', 'orange', 'soda', -6, 'headline', ['YUM!', '好吃！', 'うまっ！']],
    ['Express', '特快車', '特急', 'ticket', 'grain', 'plane', 'lagoon', 6, 'pass', ['Let’s go', '出發！', '出発！']],
    ['Record sleeve', '唱片封套', 'レコード盤', 'oval', 'rings', 'music', 'ink', -6, 'arch', ['On repeat', '單曲循環', 'リピート']],
    ['Matinee', '午場電影', '映画の半券', 'ticket', 'stripe', 'star', 'cherry', -7, 'pass', ['Showtime', '開演！', '開演！']],
    ['Sunday journal', '週末手帳', '休日の日記', 'film', 'plaid', 'leaf', 'matcha', 6, 'photo', ['Good day', '好日子', 'いい日だね']],
    ['Fruit label', '水果標籤', 'フルーツ印', 'seal', 'ribbon', 'apple', 'peach', 7, 'banner', ['Fresh!', '新鮮！', 'とれたて！']],
    ['Night market', '夜市招牌', '屋台の看板', 'box', 'stripe', 'chick', 'berry', 6, 'headline', ['Snack time', '吃宵夜', '夜食タイム']],
    ['Wish you were here', '寄張明信片', '旅のはがき', 'stamp', 'dots', 'pin', 'denim', -6, 'photo', ['Miss you', '想你了', '会いたいな']],
  ],
  love: [
    ['Love letter', '情書', 'ラブレター', 'heart', 'dots', 'heart', 'cherry', -7],
    ['Little crush', '小鹿亂撞', 'ひとめぼれ', 'air', 'none', 'heart', 'rose', 0],
    ['Ribbon hug', '蝴蝶結抱抱', 'リボンハグ', 'bow', 'plaid', 'bow', 'peach', 6],
    ['Love song', '小情歌', 'ラブソング', 'oval', 'rings', 'music', 'plum', -8],
    ['Kisses', '親親', 'キス', 'seal', 'lace', 'heart', 'berry', 4],
    ['Soul mates', '天生一對', 'おそろい', 'bubble', 'check', 'cherry', 'rose', -4],
    ['Sweetheart', '心上人', '大好き', 'heart', 'double', 'wing', 'berry', 7],
  ],
  pop: [
    ['Electric', '閃電', 'ビリビリ', 'star', 'dots', 'bolt', 'butter', -5],
    ['Blue twist', '藍色旋風', '青いツイスト', 'wave', 'ribbon', 'star', 'soda', 8],
    ['Punchline', '笑點', 'ツッコミ', 'bubble', 'stripe', 'bolt', 'peach', -9],
    ['Disco', '迪斯可', 'ディスコ', 'diamond', 'tile', 'music', 'violet', 5],
    ['Sour candy', '酸糖', 'すっぱい飴', 'flower', 'check', 'candy', 'matcha', -8],
    ['Loud and clear', '大聲說', '大声で', 'star', 'double', 'shine', 'berry', 9],
    ['Dayglow', '螢光', 'ネオン', 'box', 'waves', 'star', 'lagoon', -6],
  ],
  cafe: [
    ['Cherry soda', '櫻桃蘇打', 'クリームソーダ', 'arch', 'check', 'cherry', 'lagoon', -4],
    ['Matcha latte', '抹茶拿鐵', '抹茶ラテ', 'oval', 'stitch', 'cup', 'matcha', 5],
    ['Shortcake', '草莓蛋糕', 'ショートケーキ', 'seal', 'lace', 'berry', 'cloud', -7],
    ['Citrus', '香橙', 'オレンジ', 'flower', 'stripe', 'orange', 'butter', 5],
    ['Picnic', '野餐', 'ピクニック', 'box', 'plaid', 'apple', 'cherry', -5],
    ['Ice cream', '冰淇淋', 'アイス', 'wave', 'sprinkles', 'ice', 'rose', 8],
    ['Cocoa break', '熱可可', 'ココア', 'ticket', 'double', 'cup', 'cocoa', -7],
  ],
  garden: [
    ['Daisy chain', '雛菊花環', 'デイジー', 'air', 'lace', 'daisy', 'butter', 0],
    ['Lucky clover', '幸運草', '四つ葉', 'flower', 'stitch', 'clover', 'melon', -6],
    ['Tulip field', '鬱金香', 'チューリップ', 'arch', 'stripe', 'tulip', 'rose', 4],
    ['Orchard', '蘋果園', 'りんご園', 'stamp', 'tile', 'apple', 'matcha', -5],
    ['Fresh mint', '薄荷葉', 'ミント', 'oval', 'petals', 'leaf', 'lagoon', 7],
    ['Sunflower', '向日葵', 'ひまわり', 'flower', 'rings', 'sun', 'butter', -4],
    ['Wildflowers', '小野花', '野の花', 'wave', 'petals', 'daisy', 'violet', 9],
  ],
  pets: [
    ['Paw prints', '腳印', 'にくきゅう', 'air', 'none', 'paw', 'cocoa', 0],
    ['Best in show', '第一名', 'グランプリ', 'seal', 'double', 'ribbon', 'soda', 8],
    ['Treat time', '零食時間', 'おやつ', 'tag', 'stripe', 'bone', 'butter', -9],
    ['Cat café', '貓咪咖啡廳', '猫カフェ', 'oval', 'plaid', 'fish', 'peach', 4],
    ['Walkies', '去散步', 'おさんぽ', 'cloud', 'dots', 'paw', 'melon', -5],
    ['Little duck', '小鴨', 'ひよこ', 'flower', 'waves', 'chick', 'lagoon', 8],
    ['Pet royalty', '毛孩國王', '王さま', 'heart', 'stitch', 'crown', 'plum', -5],
  ],
  travel: [
    ['Air mail', '航空郵件', 'エアメール', 'stamp', 'stripe', 'plane', 'denim', -7],
    ['Boarding pass', '登機證', '搭乗券', 'ticket', 'double', 'plane', 'lagoon', 5],
    ['Here we are', '打卡', 'チェックイン', 'tag', 'tile', 'pin', 'peach', -6],
    ['Road trip', '公路旅行', 'ドライブ', 'arch', 'ribbon', 'flag', 'butter', 4],
    ['Sea breeze', '海風', '潮風', 'seal', 'waves', 'fish', 'soda', -8],
    ['Mountain day', '登山日', '山登り', 'diamond', 'stitch', 'flag', 'matcha', -4],
    ['Souvenir', '紀念品', 'おみやげ', 'film', 'none', 'pin', 'cocoa', 7],
  ],
  party: [
    ['Confetti', '彩帶', '紙吹雪', 'air', 'sprinkles', 'star', 'peach', 0],
    ['Happy birthday', '生日快樂', '誕生日', 'cloud', 'sprinkles', 'balloon', 'cherry', -4],
    ['A little gift', '小禮物', 'プレゼント', 'bow', 'stripe', 'gift', 'melon', 6],
    ['You did it', '你做到了', 'やったね', 'star', 'star', 'crown', 'soda', -6],
    ['Lucky day', '幸運日', 'ラッキーデー', 'ticket', 'plaid', 'clover', 'matcha', 4],
    ['Champion', '冠軍', '優勝', 'seal', 'ribbon', 'ribbon', 'butter', -6],
    ['Big wish', '許個願', 'お願い', 'arch', 'star', 'gift', 'violet', 5],
  ],
  sky: [
    ['Good morning', '早安', 'おはよう', 'cloud', 'double', 'sun', 'lagoon', -4],
    ['Sweet dreams', '好夢', 'おやすみ', 'oval', 'star', 'moon', 'marine', 6],
    ['Raindrops', '雨滴', '雨の日', 'cloud', 'stripe', 'drop', 'denim', -6],
    ['Star dust', '星塵', '星くず', 'air', 'star', 'shine', 'violet', 0],
    ['Milky way', '銀河', '天の川', 'wave', 'rings', 'star', 'plum', 8],
    ['Sunset', '夕陽', '夕焼け', 'arch', 'waves', 'cloud', 'peach', -5],
    ['Moon mail', '月亮郵局', '月の便り', 'stamp', 'star', 'moon', 'ink', 8],
  ],
  paper: [
    ['Washi tape', '紙膠帶', 'マステ', 'film', 'check', 'daisy', 'butter', -8],
    ['Notebook', '筆記本', 'ノート', 'box', 'tile', 'note', 'melon', 4],
    ['Postmark', '郵戳', '消印', 'stamp', 'double', 'heart', 'rose', 7],
    ['Gift wrap', '包裝紙', 'ラッピング', 'bow', 'stitch', 'bow', 'violet', -7],
    ['Scrapbook', '剪貼簿', 'スクラップ', 'film', 'dots', 'cherry', 'cherry', 6],
    ['Flower press', '押花', '押し花', 'tag', 'petals', 'tulip', 'cloud', -5],
    ['Memo', '便利貼', 'ふせん', 'box', 'stitch', 'pin', 'butter', -9],
  ],
  retro: [
    ['Vinyl', '黑膠', 'レコード', 'oval', 'rings', 'note', 'ink', 7],
    ['Soda shop', '汽水店', 'ソーダ屋', 'ticket', 'check', 'cherry', 'cherry', -6],
    ['Film club', '電影社', '映画部', 'film', 'stripe', 'star', 'marine', -5],
    ['Roller rink', '溜冰場', 'ローラー', 'wave', 'check', 'bolt', 'violet', 9],
    ['Radio days', '收音機', 'ラジオ', 'box', 'rings', 'music', 'peach', -7],
    ['Arcade', '遊樂場', 'ゲームセンター', 'diamond', 'check', 'bolt', 'soda', -4],
    ['Candy shop', '糖果屋', '駄菓子屋', 'seal', 'stripe', 'candy', 'berry', 5],
  ],
  seasons: [
    ['Spring bloom', '春花', '春の花', 'flower', 'petals', 'daisy', 'rose', -4],
    ['Summer splash', '夏日浪花', '夏の海', 'wave', 'waves', 'sun', 'lagoon', 6],
    ['Autumn walk', '秋日散步', '紅葉', 'stamp', 'plaid', 'leaf', 'cocoa', -5],
    ['First snow', '初雪', '初雪', 'cloud', 'dots', 'snow', 'denim', 5],
    ['Lantern light', '燈火', '灯り', 'oval', 'stripe', 'shine', 'berry', -8],
    ['Festive night', '平安夜', '聖夜', 'star', 'stitch', 'gift', 'matcha', 4],
    ['New year', '新年', 'お正月', 'seal', 'petals', 'bow', 'peach', -5],
  ],
  chat: [
    ['Hello', '嗨', 'こんにちは', 'bubble', 'double', 'shine', 'butter', -4],
    ['Thinking', '想一下', '考え中', 'cloud', 'rings', 'bubble', 'violet', 6],
    ['Thank you', '謝謝', 'ありがとう', 'heart', 'check', 'daisy', 'melon', -5],
    ['On my way', '在路上', '向かってるよ', 'air', 'stripe', 'wing', 'denim', 0],
    ['Oops', '糟糕', 'しまった', 'star', 'check', 'drop', 'lagoon', 5],
    ['Love you', '愛你', '大好きだよ', 'bubble', 'dots', 'heart', 'cherry', -5],
    ['Sing along', '一起唱', '歌おう', 'wave', 'star', 'music', 'plum', -7],
  ],
}

export const themes: Theme[] = (Object.keys(designs) as Family[]).flatMap(family =>
  designs[family].map(([en, zh, ja, shape, pattern, charm, palette, tilt, lettering, prompt]) => ({
    id: en.toLowerCase().replaceAll(' ', '-'),
    family,
    title: [en, zh, ja] as Words,
    shape,
    pattern,
    charm,
    palette,
    tilt,
    lettering,
    prompt,
  }))
)

export function themeById(id: string) {
  return themes.find(item => item.id === id)
}

export const replyPacks = {
  daily: ['Daily replies', '日常回覆', 'いつもの返事'],
  family: ['Family', '家人', '家族'],
  friends: ['Friends', '朋友', '友だち'],
  work: ['Work', '工作', '仕事'],
  love: ['Love', '另一半', '恋人'],
} satisfies Record<string, Words>

export type ReplyPack = keyof typeof replyPacks

export function replySet(t: Translate, pack: ReplyPack = 'daily') {
  if (pack === 'family')
    return [
      ['good-morning', t('Up yet?', '起床了嗎？', 'もう起きた？')],
      ['sunday-special', t('Did you eat?', '吃飽沒？', 'ごはん食べた？')],
      ['cherry-soda', t('Drink water!', '記得喝水喔！', '水分とってね')],
      ['road-trip', t('Get home safe', '路上小心！', '気をつけてね')],
      ['sunday-journal', t('I’m home!', '到家囉！', 'ただいま！')],
      ['psst', t('Call me', '有空打給我', '電話してね')],
      ['bear-hug', t('Miss you', '想你啦！', '会いたいね')],
      ['daydream', t('Sleep tight', '早點睡喔', '早く寝てね')],
    ] as const
  if (pack === 'friends')
    return [
      ['giggles', t('Hahaha!', '笑死！', 'ウケる！')],
      ['big-feelings', t('Seriously?', '真的假的？', 'マジで？')],
      ['night-market', t('Hungry?', '要吃什麼？', '何食べる？')],
      ['matinee', t('Free tonight?', '今晚有空嗎？', '今夜ひま？')],
      ['express', t('Count me in!', '我也要！', '行く行く！')],
      ['in-a-hurry', t('Almost there!', '快到了啦！', 'もうすぐ！')],
      ['superfan', t('So proud!', '太強了吧！', '最高だよ！')],
      ['record-sleeve', t('Again soon!', '下次再約！', 'また遊ぼう！')],
    ] as const
  if (pack === 'work')
    return [
      ['hello', t('Hello!', '您好！', 'おはようございます')],
      ['gold-medal', t('Got it!', '收到！', '承知しました')],
      ['notebook', t('Checking now', '確認中', '確認します')],
      ['in-a-hurry', t('One moment', '請稍等', '少々お待ちください')],
      ['postmark', t('Sent!', '寄出囉！', '送りました！')],
      ['best-in-show', t('Thank you!', '感謝您！', 'ありがとうございます')],
      ['champion', t('Nice work!', '辛苦了！', 'お疲れさまです！')],
      ['cocoa-break', t('See you tomorrow', '明天見！', 'また明日！')],
    ] as const
  if (pack === 'love')
    return [
      ['love-letter', t('Morning, love', '寶貝早安', 'おはよう！')],
      ['thinking', t('Thinking of you', '在想你', '会いたいな')],
      ['little-crush', t('Love you!', '愛你喔！', '大好き！')],
      ['bear-hug', t('Big hug', '抱緊緊', 'ぎゅっ！')],
      ['little-duck', t('You’re so cute', '好可愛喔！', 'かわいいね')],
      ['love-song', t('Our song', '我們的歌', '二人の曲')],
      ['sweetheart', t('Thank you', '有你真好', 'いつもありがとう')],
      ['moon-mail', t('Sweet dreams', '做個好夢', 'いい夢見てね')],
    ] as const
  return [
    ['good-morning', t('Morning!', '早安！', 'おはよう！')],
    ['thank-you', t('Thank you!', '謝謝你！', 'ありがとう！')],
    ['electric', t('OK!', '好喔！', '了解！')],
    ['in-a-hurry', t('On my way', '快到了！', '今行くよ！')],
    ['superfan', t('You got this!', '加油！', 'がんばって！')],
    ['bear-hug', t('Love you!', '愛你喔！', '大好き！')],
    ['oops', t('Sorry!', '拍謝啦！', 'ごめんね！')],
    ['sweet-dreams', t('Good night', '晚安', 'おやすみ')],
  ] as const
}

export function demoDesign(t: Translate, reply: string | null, theme: string) {
  const item = reply !== null && /^[0-7]$/.test(reply) ? replySet(t)[Number(reply)] : undefined
  return item ? { theme: item[0], caption: item[1] } : { theme, caption: '' }
}
