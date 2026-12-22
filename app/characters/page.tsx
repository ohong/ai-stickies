import { getLocale } from '@/src/lib/server-locale'
import { Header } from '../components/layout/header'
import { CharacterLibrary } from './library'
import '../create/studio.css'

export async function generateMetadata() {
  const { t } = await getLocale()
  return { title: t('My characters', '我的角色', 'マイキャラクター', 'ตัวละครของฉัน'), robots: { index: false } }
}

export default async function CharactersPage({
  searchParams,
}: {
  searchParams: Promise<{ selected?: string; page?: string }>
}) {
  const { selected, page } = await searchParams
  const query = new URLSearchParams()
  if (typeof selected === 'string') query.set('selected', selected)
  else if (typeof page === 'string') query.set('page', page)
  return (
    <>
      <Header />
      <main className="studio" id="main-content">
        <CharacterLibrary key={query.toString()} query={query.toString()} />
      </main>
    </>
  )
}
