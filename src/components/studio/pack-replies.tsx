'use client'

import { useEffect, useMemo, useState } from 'react'
import { useLocale } from '@/app/components/locale-provider'
import { translator, type Locale } from '@/src/lib/locale'
import { replyPacks, replySet, type ReplyPack } from '@/src/lib/studio/themes'

export interface PackDetails {
  personalContext: string
  captions: string[]
}

export function PackReplies({ language, onChange }: {
  language: Locale
  onChange: (details: PackDetails) => void
}) {
  const { t } = useLocale()
  const [pack, setPack] = useState<ReplyPack>('daily')
  const [edits, setEdits] = useState<Record<string, Record<number, string>>>({})
  const key = language + '/' + pack
  const captions = useMemo(() => replySet(translator(language), pack)
    .map(([, caption], i) => edits[key]?.[i] ?? caption), [edits, key, language, pack])

  useEffect(() => {
    onChange({ personalContext: '[theme:' + pack + ']', captions: captions.map(text => text.trim()) })
  }, [onChange, pack, captions])

  return <div className="pack-replies grid gap-4 text-left">
    <label className="font-bold">
      {t('Who is this pack for?', '這組貼圖想送給誰？', '誰に送りたい？', 'อยากส่งให้ใคร')}
      <select className="mt-1 w-full rounded-xl border bg-white p-3" value={pack} onChange={e => setPack(e.target.value as ReplyPack)}>
        {(Object.keys(replyPacks) as ReplyPack[]).map(id => <option key={id} value={id}>{t(...replyPacks[id])}</option>)}
      </select>
    </label>
    <fieldset>
      <legend className="font-bold">{t('Make these eight replies yours', '改成你常說的八句話', '8つの返事を自分の言葉に', 'ปรับ 8 ข้อความให้เป็นคำพูดของคุณ')}</legend>
      <p className="mt-1 mb-2 font-normal leading-snug text-muted-foreground">
        {t('Add a nickname or an inside joke. Clear a line for a wordless sticker.', '可以放暱稱、家人才懂的梗。留空就不加字。', 'あだ名や内輪ネタも入れられます。空欄なら文字なしになります。', 'ใส่ชื่อเล่นหรือมุกที่รู้กัน ถ้าไม่อยากใส่ข้อความให้ลบออก')}
      </p>
      <div className="grid gap-2 sm:grid-cols-2" lang={language}>
        {captions.map((text, i) => <input key={i} className="min-w-0 w-full rounded-xl border bg-white p-3 font-semibold"
          aria-label={t(`Sticker caption ${i+1}`, `貼圖文字 ${i+1}`, `スタンプの言葉 ${i+1}`, `ข้อความบนสติกเกอร์ ${i+1}`)}
          value={text} maxLength={40} onChange={e => {
            const value = e.currentTarget.value
            setEdits(old => ({ ...old, [key]: { ...old[key], [i]: value } }))
          }} />)}
      </div>
    </fieldset>
  </div>
}
