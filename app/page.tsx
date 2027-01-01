import { Header } from './components/layout/header'
import { Footer } from './components/layout/footer'
import { Hero } from './components/landing/hero'
import { ChatDemo } from './components/landing/chat-demo'
import { StickerSamples } from './components/landing/sticker-samples'
import { Features } from './components/landing/features'
import { FAQ } from './components/landing/faq'
import { getLocale } from '@/src/lib/server-locale'
import { getAppUrl, isStripeCheckoutConfigured } from '@/src/lib/config'
import './landing.css'

export async function generateMetadata() {
  const { locale } = await getLocale()
  const site = getAppUrl()
  return {
    alternates: {
      canonical: `${site}/${locale}`,
      languages: { en: `${site}/en`, 'zh-TW': `${site}/zh-TW`, ja: `${site}/ja`, th: `${site}/th`, 'x-default': site },
    },
  }
}

export default function Home() {
  const checkoutAvailable = isStripeCheckoutConfigured()
  return (
    <>
      <Header />
      <main id="main-content" className="landing">
        <Hero />
        <StickerSamples />
        <Features />
        <ChatDemo />
        <FAQ checkoutAvailable={checkoutAvailable} />
      </main>
      <Footer />
    </>
  )
}
