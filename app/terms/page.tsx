import Link from 'next/link'
import { PACK_PRICE } from '@/src/constants/pack-price'

export const metadata = { title: 'Terms of use | AI Stickies' }

export default function Terms() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-6 py-16">
      <Link href="/">AI Stickies</Link>
      <h1 className="text-3xl font-bold">Terms of use</h1>
      <p>
        Upload photos you have permission to use. Get permission from the people
        pictured before sharing stickers made from their photos.
      </p>
      <p>
        Review each generated image and caption before sending it. Previews
        are free. One payment of {PACK_PRICE} buys 10 stickers in your selected
        style. If generation fails, you can retry your purchased pack from
        your results.
      </p>
      <p>
        Publishing a pack lets other people view and download its stickers. You
        can unpublish it from your results. People can keep copies they already
        downloaded.
      </p>
      <p>
        Individual messaging platforms decide whether to accept a submitted
        pack.
      </p>
      <Link className="underline" href="/privacy">
        How we handle photos and stickers
      </Link>
    </main>
  )
}
