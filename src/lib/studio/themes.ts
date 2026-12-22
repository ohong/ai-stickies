import type { Translate } from '@/src/lib/locale'
import type { Language } from '@/src/types'

export type Words = [string, string, string, string?]
type ThemeWords = [string, string, string, string]
export const families = {
  reactions: ['Reactions', '心情', 'リアクション', 'อารมณ์'],
  prints: ['Print shop', '印刷風', 'ポスター', 'งานพิมพ์'],
  love: ['Love', '愛心', 'ラブ', 'ความรัก'],
  pop: ['Pop', '普普風', 'ポップ', 'ป๊อป'],
  cafe: ['Café', '咖啡廳', 'カフェ', 'คาเฟ่'],
  garden: ['Garden', '花園', '花と緑', 'สวน'],
  pets: ['Pets', '毛小孩', 'ペット', 'สัตว์เลี้ยง'],
  travel: ['Travel', '旅行', '旅', 'ท่องเที่ยว'],
  party: ['Party', '慶祝', 'お祝い', 'ปาร์ตี้'],
  sky: ['Sky', '天空', '空', 'ท้องฟ้า'],
  paper: ['Paper', '紙膠帶', '手帳', 'กระดาษ'],
  retro: ['Retro', '復古', 'レトロ', 'ย้อนยุค'],
  seasons: ['Seasons', '四季', '四季', 'ฤดูกาล'],
  chat: ['Chat', '聊天', 'トーク', 'แชต'],
} satisfies Record<string, ThemeWords>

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
  title: ThemeWords
  shape: Shape
  pattern: Pattern
  charm: Charm
  palette: Palette
  tilt: number
  lettering?: Lettering
  prompt?: ThemeWords
}
type Design = [string, string, string, string, Shape, Pattern, Charm, Palette, number, Lettering?, ThemeWords?]

const designs: Record<Family, Design[]> = {
  reactions: [
    ['Big feelings', '太驚訝', 'びっくり', 'ตกใจสุด ๆ', 'air', 'none', 'bolt', 'butter', -7, 'shout', ['WHOA!', '哇！', 'えっ！', 'โห!']],
    ['Bear hug', '抱緊緊', 'ぎゅっと', 'กอดแน่น ๆ', 'air', 'none', 'heart', 'rose', 4, 'arch', ['Hugs!', '抱抱！', 'ぎゅっ！', 'กอดหน่อย!']],
    ['In a hurry', '趕路中', 'ダッシュ', 'รีบสุด ๆ', 'air', 'none', 'wing', 'soda', -8, 'trail', ['Coming!', '馬上到！', '今行く！', 'ไปแล้ว!']],
    ['Gold medal', '金牌', '金メダル', 'เหรียญทอง', 'seal', 'double', 'ribbon', 'butter', 6, 'banner', ['Bravo!', '超棒！', 'すごい！', 'เก่งมาก!']],
    ['Daydream', '白日夢', 'うたた寝', 'ฝันกลางวัน', 'cloud', 'star', 'moon', 'violet', -5, 'arch', ['Zzz…', '想睡了', 'ねむい…', 'ง่วงแล้ว…']],
    ['Psst', '悄悄話', 'ひそひそ', 'กระซิบ', 'air', 'none', 'cherry', 'cherry', 7, 'bubble', ['Hey!', '欸欸！', 'ねえねえ', 'นี่ ๆ!']],
    ['Superfan', '應援團', '応援団', 'กองเชียร์', 'air', 'none', 'star', 'denim', 6, 'shout', ['Go go!', '加油！', 'ファイト！', 'สู้ ๆ!']],
    ['Giggles', '笑翻了', '大笑い', 'ขำกลิ้ง', 'air', 'none', 'music', 'melon', 5, 'trail', ['Haha!', '哈哈哈！', 'あはは！', 'ฮ่า ๆ!']],
  ],
  prints: [
    ['Sunday special', '週日特餐', '日曜ランチ', 'เมนูวันอาทิตย์', 'box', 'check', 'orange', 'soda', -6, 'headline', ['YUM!', '好吃！', 'うまっ！', 'อร่อย!']],
    ['Express', '特快車', '特急', 'รถด่วน', 'ticket', 'grain', 'plane', 'lagoon', 6, 'pass', ['Let’s go', '出發！', '出発！', 'ไปกัน']],
    ['Record sleeve', '唱片封套', 'レコード盤', 'ปกแผ่นเสียง', 'oval', 'rings', 'music', 'ink', -6, 'arch', ['On repeat', '單曲循環', 'リピート', 'วนไป']],
    ['Matinee', '午場電影', '映画の半券', 'หนังรอบบ่าย', 'ticket', 'stripe', 'star', 'cherry', -7, 'pass', ['Showtime', '開演！', '開演！', 'เริ่มแล้ว']],
    ['Sunday journal', '週末手帳', '休日の日記', 'บันทึกวันหยุด', 'film', 'plaid', 'leaf', 'matcha', 6, 'photo', ['Good day', '好日子', 'いい日だね', 'วันดี ๆ']],
    ['Fruit label', '水果標籤', 'フルーツ印', 'ป้ายผลไม้', 'seal', 'ribbon', 'apple', 'peach', 7, 'banner', ['Fresh!', '新鮮！', 'とれたて！', 'สดใหม่!']],
    ['Night market', '夜市招牌', '屋台の看板', 'ตลาดกลางคืน', 'box', 'stripe', 'chick', 'berry', 6, 'headline', ['Snack time', '吃宵夜', '夜食タイム', 'เวลาของว่าง']],
    ['Wish you were here', '寄張明信片', '旅のはがき', 'อยากให้มาอยู่ด้วย', 'stamp', 'dots', 'pin', 'denim', -6, 'photo', ['Miss you', '想你了', '会いたいな', 'คิดถึงนะ']],
  ],
  love: [
    ['Love letter', '情書', 'ラブレター', 'จดหมายรัก', 'heart', 'dots', 'heart', 'cherry', -7],
    ['Little crush', '小鹿亂撞', 'ひとめぼれ', 'แอบชอบ', 'air', 'none', 'heart', 'rose', 0],
    ['Ribbon hug', '蝴蝶結抱抱', 'リボンハグ', 'อ้อมกอดติดโบ', 'bow', 'plaid', 'bow', 'peach', 6],
    ['Love song', '小情歌', 'ラブソング', 'เพลงรัก', 'oval', 'rings', 'music', 'plum', -8],
    ['Kisses', '親親', 'キス', 'จุ๊บ ๆ', 'seal', 'lace', 'heart', 'berry', 4],
    ['Soul mates', '天生一對', 'おそろい', 'คู่แท้', 'bubble', 'check', 'cherry', 'rose', -4],
    ['Sweetheart', '心上人', '大好き', 'คนดีของใจ', 'heart', 'double', 'wing', 'berry', 7],
  ],
  pop: [
    ['Electric', '閃電', 'ビリビリ', 'สายฟ้า', 'star', 'dots', 'bolt', 'butter', -5],
    ['Blue twist', '藍色旋風', '青いツイスト', 'พายุสีฟ้า', 'wave', 'ribbon', 'star', 'soda', 8],
    ['Punchline', '笑點', 'ツッコミ', 'มุกเด็ด', 'bubble', 'stripe', 'bolt', 'peach', -9],
    ['Disco', '迪斯可', 'ディスコ', 'ดิสโก้', 'diamond', 'tile', 'music', 'violet', 5],
    ['Sour candy', '酸糖', 'すっぱい飴', 'ลูกอมเปรี้ยว', 'flower', 'check', 'candy', 'matcha', -8],
    ['Loud and clear', '大聲說', '大声で', 'ดังฟังชัด', 'star', 'double', 'shine', 'berry', 9],
    ['Dayglow', '螢光', 'ネオン', 'นีออน', 'box', 'waves', 'star', 'lagoon', -6],
  ],
  cafe: [
    ['Cherry soda', '櫻桃蘇打', 'クリームソーダ', 'เชอร์รีโซดา', 'arch', 'check', 'cherry', 'lagoon', -4],
    ['Matcha latte', '抹茶拿鐵', '抹茶ラテ', 'มัทฉะลาเต้', 'oval', 'stitch', 'cup', 'matcha', 5],
    ['Shortcake', '草莓蛋糕', 'ショートケーキ', 'ชอร์ตเค้ก', 'seal', 'lace', 'berry', 'cloud', -7],
    ['Citrus', '香橙', 'オレンジ', 'ส้มสด', 'flower', 'stripe', 'orange', 'butter', 5],
    ['Picnic', '野餐', 'ピクニック', 'ปิกนิก', 'box', 'plaid', 'apple', 'cherry', -5],
    ['Ice cream', '冰淇淋', 'アイス', 'ไอศกรีม', 'wave', 'sprinkles', 'ice', 'rose', 8],
    ['Cocoa break', '熱可可', 'ココア', 'พักจิบโกโก้', 'ticket', 'double', 'cup', 'cocoa', -7],
  ],
  garden: [
    ['Daisy chain', '雛菊花環', 'デイジー', 'พวงเดซี่', 'air', 'lace', 'daisy', 'butter', 0],
    ['Lucky clover', '幸運草', '四つ葉', 'โคลเวอร์นำโชค', 'flower', 'stitch', 'clover', 'melon', -6],
    ['Tulip field', '鬱金香', 'チューリップ', 'ทุ่งทิวลิป', 'arch', 'stripe', 'tulip', 'rose', 4],
    ['Orchard', '蘋果園', 'りんご園', 'สวนผลไม้', 'stamp', 'tile', 'apple', 'matcha', -5],
    ['Fresh mint', '薄荷葉', 'ミント', 'มิ้นต์สด', 'oval', 'petals', 'leaf', 'lagoon', 7],
    ['Sunflower', '向日葵', 'ひまわり', 'ทานตะวัน', 'flower', 'rings', 'sun', 'butter', -4],
    ['Wildflowers', '小野花', '野の花', 'ดอกไม้ป่า', 'wave', 'petals', 'daisy', 'violet', 9],
  ],
  pets: [
    ['Paw prints', '腳印', 'にくきゅう', 'รอยเท้า', 'air', 'none', 'paw', 'cocoa', 0],
    ['Best in show', '第一名', 'グランプリ', 'รางวัลชนะเลิศ', 'seal', 'double', 'ribbon', 'soda', 8],
    ['Treat time', '零食時間', 'おやつ', 'ได้เวลากินขนม', 'tag', 'stripe', 'bone', 'butter', -9],
    ['Cat café', '貓咪咖啡廳', '猫カフェ', 'คาเฟ่แมว', 'oval', 'plaid', 'fish', 'peach', 4],
    ['Walkies', '去散步', 'おさんぽ', 'ไปเดินเล่น', 'cloud', 'dots', 'paw', 'melon', -5],
    ['Little duck', '小鴨', 'ひよこ', 'ลูกเป็ด', 'flower', 'waves', 'chick', 'lagoon', 8],
    ['Pet royalty', '毛孩國王', '王さま', 'เจ้าสี่ขาตัวน้อย', 'heart', 'stitch', 'crown', 'plum', -5],
  ],
  travel: [
    ['Air mail', '航空郵件', 'エアメール', 'ไปรษณีย์อากาศ', 'stamp', 'stripe', 'plane', 'denim', -7],
    ['Boarding pass', '登機證', '搭乗券', 'บัตรขึ้นเครื่อง', 'ticket', 'double', 'plane', 'lagoon', 5],
    ['Here we are', '打卡', 'チェックイン', 'ถึงแล้ว', 'tag', 'tile', 'pin', 'peach', -6],
    ['Road trip', '公路旅行', 'ドライブ', 'ขับรถเที่ยว', 'arch', 'ribbon', 'flag', 'butter', 4],
    ['Sea breeze', '海風', '潮風', 'ลมทะเล', 'seal', 'waves', 'fish', 'soda', -8],
    ['Mountain day', '登山日', '山登り', 'วันปีนเขา', 'diamond', 'stitch', 'flag', 'matcha', -4],
    ['Souvenir', '紀念品', 'おみやげ', 'ของฝาก', 'film', 'none', 'pin', 'cocoa', 7],
  ],
  party: [
    ['Confetti', '彩帶', '紙吹雪', 'กระดาษโปรย', 'air', 'sprinkles', 'star', 'peach', 0],
    ['Happy birthday', '生日快樂', '誕生日', 'สุขสันต์วันเกิด', 'cloud', 'sprinkles', 'balloon', 'cherry', -4],
    ['A little gift', '小禮物', 'プレゼント', 'ของขวัญเล็ก ๆ', 'bow', 'stripe', 'gift', 'melon', 6],
    ['You did it', '你做到了', 'やったね', 'ทำได้แล้ว', 'star', 'star', 'crown', 'soda', -6],
    ['Lucky day', '幸運日', 'ラッキーデー', 'วันโชคดี', 'ticket', 'plaid', 'clover', 'matcha', 4],
    ['Champion', '冠軍', '優勝', 'แชมป์', 'seal', 'ribbon', 'ribbon', 'butter', -6],
    ['Big wish', '許個願', 'お願い', 'ขอพร', 'arch', 'star', 'gift', 'violet', 5],
  ],
  sky: [
    ['Good morning', '早安', 'おはよう', 'อรุณสวัสดิ์', 'cloud', 'double', 'sun', 'lagoon', -4],
    ['Sweet dreams', '好夢', 'おやすみ', 'ฝันหวาน', 'oval', 'star', 'moon', 'marine', 6],
    ['Raindrops', '雨滴', '雨の日', 'หยาดฝน', 'cloud', 'stripe', 'drop', 'denim', -6],
    ['Star dust', '星塵', '星くず', 'ละอองดาว', 'air', 'star', 'shine', 'violet', 0],
    ['Milky way', '銀河', '天の川', 'ทางช้างเผือก', 'wave', 'rings', 'star', 'plum', 8],
    ['Sunset', '夕陽', '夕焼け', 'ตะวันลับฟ้า', 'arch', 'waves', 'cloud', 'peach', -5],
    ['Moon mail', '月亮郵局', '月の便り', 'จดหมายจากดวงจันทร์', 'stamp', 'star', 'moon', 'ink', 8],
  ],
  paper: [
    ['Washi tape', '紙膠帶', 'マステ', 'เทปวาชิ', 'film', 'check', 'daisy', 'butter', -8],
    ['Notebook', '筆記本', 'ノート', 'สมุดบันทึก', 'box', 'tile', 'note', 'melon', 4],
    ['Postmark', '郵戳', '消印', 'ตราไปรษณีย์', 'stamp', 'double', 'heart', 'rose', 7],
    ['Gift wrap', '包裝紙', 'ラッピング', 'กระดาษห่อของขวัญ', 'bow', 'stitch', 'bow', 'violet', -7],
    ['Scrapbook', '剪貼簿', 'スクラップ', 'สมุดภาพ', 'film', 'dots', 'cherry', 'cherry', 6],
    ['Flower press', '押花', '押し花', 'ดอกไม้ทับแห้ง', 'tag', 'petals', 'tulip', 'cloud', -5],
    ['Memo', '便利貼', 'ふせん', 'โน้ตเตือนใจ', 'box', 'stitch', 'pin', 'butter', -9],
  ],
  retro: [
    ['Vinyl', '黑膠', 'レコード', 'แผ่นเสียง', 'oval', 'rings', 'note', 'ink', 7],
    ['Soda shop', '汽水店', 'ソーダ屋', 'ร้านน้ำอัดลม', 'ticket', 'check', 'cherry', 'cherry', -6],
    ['Film club', '電影社', '映画部', 'ชมรมหนัง', 'film', 'stripe', 'star', 'marine', -5],
    ['Roller rink', '溜冰場', 'ローラー', 'ลานสเกต', 'wave', 'check', 'bolt', 'violet', 9],
    ['Radio days', '收音機', 'ラジオ', 'ยุควิทยุ', 'box', 'rings', 'music', 'peach', -7],
    ['Arcade', '遊樂場', 'ゲームセンター', 'ตู้เกม', 'diamond', 'check', 'bolt', 'soda', -4],
    ['Candy shop', '糖果屋', '駄菓子屋', 'ร้านลูกอม', 'seal', 'stripe', 'candy', 'berry', 5],
  ],
  seasons: [
    ['Spring bloom', '春花', '春の花', 'ดอกไม้ฤดูใบไม้ผลิ', 'flower', 'petals', 'daisy', 'rose', -4],
    ['Summer splash', '夏日浪花', '夏の海', 'คลื่นฤดูร้อน', 'wave', 'waves', 'sun', 'lagoon', 6],
    ['Autumn walk', '秋日散步', '紅葉', 'เดินชมใบไม้เปลี่ยนสี', 'stamp', 'plaid', 'leaf', 'cocoa', -5],
    ['First snow', '初雪', '初雪', 'หิมะแรก', 'cloud', 'dots', 'snow', 'denim', 5],
    ['Lantern light', '燈火', '灯り', 'แสงโคม', 'oval', 'stripe', 'shine', 'berry', -8],
    ['Festive night', '平安夜', '聖夜', 'คืนฉลอง', 'star', 'stitch', 'gift', 'matcha', 4],
    ['New year', '新年', 'お正月', 'ปีใหม่', 'seal', 'petals', 'bow', 'peach', -5],
  ],
  chat: [
    ['Hello', '嗨', 'こんにちは', 'สวัสดี', 'bubble', 'double', 'shine', 'butter', -4],
    ['Thinking', '想一下', '考え中', 'กำลังคิด', 'cloud', 'rings', 'bubble', 'violet', 6],
    ['Thank you', '謝謝', 'ありがとう', 'ขอบคุณนะ', 'heart', 'check', 'daisy', 'melon', -5],
    ['On my way', '在路上', '向かってるよ', 'กำลังไป', 'air', 'stripe', 'wing', 'denim', 0],
    ['Oops', '糟糕', 'しまった', 'อุ๊ย', 'star', 'check', 'drop', 'lagoon', 5],
    ['Love you', '愛你', '大好きだよ', 'รักนะ', 'bubble', 'dots', 'heart', 'cherry', -5],
    ['Sing along', '一起唱', '歌おう', 'ร้องตาม', 'wave', 'star', 'music', 'plum', -7],
  ],
}

export const themes: Theme[] = (Object.keys(designs) as Family[]).flatMap(family =>
  designs[family].map(([en, zh, ja, th, shape, pattern, charm, palette, tilt, lettering, prompt]) => ({
    id: en.toLowerCase().replaceAll(' ', '-'),
    family,
    title: [en, zh, ja, th] as ThemeWords,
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
  daily: ['Daily replies', '日常回覆', 'いつもの返事', 'คุยกันทุกวัน'],
  family: ['Family', '家人', '家族', 'ครอบครัว'],
  friends: ['Friends', '朋友', '友だち', 'เพื่อน'],
  work: ['Work', '工作', '仕事', 'ที่ทำงาน'],
  love: ['Love', '另一半', '恋人', 'คู่รัก'],
  home: ['At home', '家裡大小事', '家のこと', 'ที่บ้าน'],
  lunar: ['Lunar New Year', '農曆新年', '春節', 'ตรุษจีน'],
  oshogatsu: ['Japanese New Year', '日本新年', 'お正月', 'ปีใหม่ญี่ปุ่น'],
  mothers: ['Mother’s Day', '母親節', '母の日', 'วันแม่'],
  birthdays: ['Birthdays', '生日', '誕生日', 'วันเกิด'],
} satisfies Record<string, ThemeWords>

export type ReplyPack = keyof typeof replyPacks

export interface ReplyOptions {
  language?: Language
  replyPack?: ReplyPack
  captions?: string[]
}

export function themedReaction(emotion?: string | null) {
  const match = /^([a-z]+)-([1-8])$/.exec(emotion?.toLowerCase() ?? '')
  if (!match || !Object.hasOwn(replyPacks, match[1])) return
  return { pack: match[1] as ReplyPack, index: Number(match[2]) - 1 }
}

export function replySet(t: Translate, pack: ReplyPack = 'daily') {
  if (pack === 'home')
    return [
      ['road-trip', t('Leaving now', '出門囉', '行ってきます', 'ออกแล้วนะ')],
      ['here-we-are', t('I’m here', '到囉', '着いたよ', 'ถึงแล้วนะ')],
      ['night-market', t('Dinner’s ready', '吃飯囉', 'ごはんだよ', 'กินข้าวกัน')],
      ['thinking', t('Home for dinner?', '回家吃飯嗎？', '夕飯いる？', 'กลับมากินข้าวไหม')],
      ['in-a-hurry', t('I’ll be late', '晚點回家', '遅くなるね', 'วันนี้กลับดึกนะ')],
      ['orchard', t('Need anything?', '要買什麼嗎？', '何か買う？', 'ฝากซื้ออะไรไหม')],
      ['cocoa-break', t('Get some rest', '多休息喔', 'ゆっくり休んで', 'พักบ้างนะ')],
      ['bear-hug', t('Love you lots', '最愛你了', '大好きだよ', 'รักมากนะ')],
    ] as const
  if (pack === 'lunar')
    return [
      ['lantern-light', t('Happy New Year!', '新年快樂！', '春節おめでとう', 'ซินเจียยู่อี่')],
      ['fruit-label', t('Good fortune!', '大吉大利', '福が来ますように', 'ซินนี้ฮวดไช้')],
      ['gold-medal', t('Prosperity!', '恭喜發財', '商売繁盛', 'เฮง ๆ รวย ๆ')],
      ['gift-wrap', t('Red packet time!', '紅包拿來！', 'お年玉ちょうだい', 'ขออั่งเปาหน่อย')],
      ['sunday-special', t('Reunion dinner', '吃團圓飯囉', '家族でごちそう', 'กินข้าวพร้อมหน้า')],
      ['sea-breeze', t('Abundance!', '年年有餘', '豊かな一年に', 'เหลือกินเหลือใช้')],
      ['lucky-clover', t('Good health', '身體健康', '健康第一', 'สุขภาพแข็งแรง')],
      ['big-wish', t('Wishes come true', '心想事成', '願いが叶うよ', 'สมหวังทุกเรื่อง')],
    ] as const
  if (pack === 'oshogatsu')
    return [
      ['new-year', t('Happy New Year!', '新年快樂！', 'あけましておめでとう', 'สวัสดีปีใหม่!')],
      ['postmark', t('Here’s to us!', '今年也請多指教', '今年もよろしく', 'ปีนี้ฝากตัวด้วยนะ')],
      ['good-morning', t('First sunrise', '新年第一道曙光', '初日の出', 'แสงแรกของปี')],
      ['big-wish', t('First shrine visit', '新年初參拜', '初詣に行こう', 'ไหว้พระรับปีใหม่')],
      ['lucky-day', t('Great luck!', '抽到大吉！', '大吉だ！', 'ดวงดีสุด ๆ!')],
      ['sunday-special', t('Time for mochi', '吃年糕囉', 'おもち食べよう', 'กินโมจิกัน')],
      ['sweet-dreams', t('Sweet first dream', '新年好夢', 'いい初夢を', 'ฝันดีรับปีใหม่')],
      ['you-did-it', t('A great year ahead', '祝你有個好年', 'よい一年に！', 'ขอให้เป็นปีที่ดี')],
    ] as const
  if (pack === 'mothers')
    return [
      ['flower-press', t('Happy Mother’s Day', '母親節快樂', '母の日おめでとう', 'สุขสันต์วันแม่')],
      ['love-letter', t('Thanks, Mom', '謝謝媽媽', 'お母さんありがとう', 'ขอบคุณนะแม่')],
      ['little-crush', t('Love you, Mom', '媽媽我愛你', 'お母さん大好き', 'รักแม่นะ')],
      ['tulip-field', t('Flowers for you', '送媽媽一束花', 'お花をどうぞ', 'ดอกไม้ให้แม่')],
      ['cocoa-break', t('Take a break', '今天好好休息', '今日は休んでね', 'วันนี้แม่พักนะ')],
      ['best-in-show', t('Best mom ever', '媽媽最棒！', 'お母さん最高！', 'แม่เก่งที่สุด')],
      ['bear-hug', t('Hugs for Mom', '抱抱媽媽', 'ぎゅっとハグ', 'กอดแม่นะ')],
      ['moon-mail', t('Miss you, Mom', '想媽媽了', '会いたいな', 'คิดถึงแม่จัง')],
    ] as const
  if (pack === 'birthdays')
    return [
      ['happy-birthday', t('Happy birthday!', '生日快樂！', 'お誕生日おめでとう', 'สุขสันต์วันเกิด!')],
      ['big-wish', t('Make a wish', '快許願！', '願い事してね', 'อธิษฐานเลย')],
      ['shortcake', t('Cake time!', '吃蛋糕囉！', 'ケーキ食べよう', 'กินเค้กกัน!')],
      ['confetti', t('Let’s celebrate', '一起慶祝！', 'お祝いしよう', 'ไปฉลองกัน')],
      ['a-little-gift', t('This is for you', '送給你！', 'プレゼントだよ', 'ของขวัญให้เธอ')],
      ['champion', t('Your day!', '今天你最大！', '今日は主役！', 'วันนี้วันของเธอ')],
      ['sunflower', t('Keep smiling', '天天開心', '笑顔いっぱいの年に', 'ยิ้มเยอะ ๆ นะ')],
      ['bear-hug', t('Birthday hug', '生日抱抱', 'お祝いのハグ', 'กอดวันเกิด')],
    ] as const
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
