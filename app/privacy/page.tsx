import Link from 'next/link'

export const metadata = { title: 'Privacy | AI Stickies' }

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-6 py-16">
      <Link href="/">AI Stickies</Link>
      <h1 className="text-3xl font-bold">Privacy</h1>
      <p>
        AI Stickies stores your uploaded photo, style choices, captions and
        generated stickers in Supabase. A session cookie connects your browser
        to your work. Signing in can attach that work to your account.
      </p>
      <p>
        Runway or Google Gemini processes image references and prompts to draw
        stickers, depending on the configured image provider. Gemini stores
        background requests and results so AI Stickies can resume interrupted
        jobs. When enabled, Fireworks processes text descriptions to suggest
        scenes and captions. Leave sensitive details out of your descriptions.
      </p>
      <p>
        Image previews use temporary signed links. Anyone who receives one can
        open it while it is valid. Publishing a pack adds it to the public
        gallery and enables downloads. Unpublish it in your results to remove
        public access to the pack page.
      </p>
      <p>
        Inactive anonymous sessions are scheduled for cleanup. Signed-in work
        and published packs are retained. Stripe receives your email address
        for checkout and receipts. We store the payment reference and the
        selected style for each order.
      </p>
      <p>
        For help, contact the maintainers through the project. Keep private
        photos, account information and payment details out of public issues.
      </p>
      <a
        className="underline"
        href="https://github.com/ohong/ai-stickies/issues"
      >
        Contact the project
      </a>
    </main>
  )
}
