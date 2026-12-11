# AI Stickies

**Turn any selfie into personalized messaging stickers in seconds.**

Upload a photo and preview five styles for free. Choose one style and buy a pack of 10 personalized stickers for $9.99. Download individual stickers or export a set for LINE Creators Market and other messaging platforms.

## Why Stickers?

Messaging stickers are a $1B+ market hiding in plain sight. LINE alone generates $200M+ annually from stickers, with 1 billion+ sent daily across Asia. WhatsApp, WeChat, and KakaoTalk serve billions more users hungry for personal expression.

The problem? Creating stickers today requires illustration skills or expensive commissions. Existing AI image generators produce photorealistic outputs—not the cute, kawaii aesthetic that dominates sticker culture.

AI Stickies bridges this gap: **Bitmoji-style personalization powered by state-of-the-art image generation.**

## The Opportunity

We're starting with LINE's 200M+ users in Japan, Taiwan, Thailand, and Indonesia. From there, we expand to:

- **WhatsApp** (2B+ users)
- **WeChat** (1.3B+ users)  
- **KakaoTalk** (50M+ users in Korea)

Each platform has unique sticker formats and cultural preferences—but the core technology is the same. One generation engine, multiple distribution channels.

## Tech Stack

- **Frontend:** Next.js 16, React 19, TypeScript, Tailwind CSS 4
- **Backend:** Supabase (PostgreSQL + private upload and sticker storage served through signed URLs)
- **Image Generation:** Google Nano Banana 3 in production. Developers can also select Runway Gen-4 Image Turbo. See [provider setup and costs](docs/SETUP.md).
- **Prompt Optimization:** Fireworks AI
- **Payments:** Stripe Checkout for individual sticker pack orders
- **Package Manager:** Bun
- **Testing:** Vitest unit tests and Playwright E2E tests
- **Deployment:** Vercel

## Status

See [setup and release checks](docs/SETUP.md) for the current purchase and generation flow. The [original product spec](docs/specs.md) and [July 2026 implementation audit](docs/audit-2026-07-06.md) record earlier versions.
