import Link from 'next/link'
import { Header } from '@/app/components/layout/header'
import { Footer } from '@/app/components/layout/footer'
import { Button } from '@/components/ui/button'
import { PACK_PRICE } from '@/src/constants/pack-price'
import { isStripeCheckoutConfigured } from '@/src/lib/config'

export const metadata = {
  title: 'Pricing',
  description: 'Preview your styles for free. Buy 10 personalized stickers for $9.99.',
}

export const dynamic = 'force-dynamic'

export default function PricingPage() {
  const checkoutAvailable = isStripeCheckoutConfigured()
  return (
    <>
      <Header />
      <main id="main-content" className="mx-auto max-w-2xl px-4 pb-20 pt-28 text-center">
        <h1 className="text-4xl font-bold">10 stickers for {PACK_PRICE}</h1>
        <p className="mx-auto mt-4 max-w-md text-muted-foreground">
          Upload a photo to preview five styles for free.
          {checkoutAvailable
            ? ' Choose your favorite and buy a pack of 10 personalized stickers with one payment.'
            : ' Pack purchases are temporarily unavailable.'}
        </p>
        <Button asChild size="lg" className="mt-6">
          <Link href="/create">Start free preview</Link>
        </Button>
      </main>
      <Footer />
    </>
  )
}
