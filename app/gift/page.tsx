import type { Metadata } from 'next'
import { Header } from '@/app/components/layout/header'
import { GiftReader } from './reader'
import '@/src/components/studio/editor.css'

export const metadata: Metadata = { robots: { index: false, follow: false } }

export default function GiftPage() {
  return <>
    <Header />
    <main id="main-content" className="mx-auto grid w-full max-w-2xl gap-5 px-4 py-9 text-center">
      <GiftReader />
    </main>
  </>
}
