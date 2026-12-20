# AI Stickies

Turn a photo into eight editable stickers for LINE. Try a [sample pack](https://aistickies.com/create/styles?example=garden&set=1) or [cut out a photo](https://aistickies.com/create/instant) on your device. Switch between English, Traditional Chinese and Japanese. Choose everyday replies or messages for family, friends, work or a partner.

- Use any of 100 themes for free. Upload a photo for five AI previews if you want a drawing. When checkout is available, a one-time $9.99 purchase includes ten different reactions in one drawing style.
- Share transparent PNGs or use the [LINE Creators Market ZIP](docs/LINE_SPECS.md) for sets of 8, 16, 24, 32 or 40. Publishing requires LINE review. The optional [LINE Official Account connection](docs/SETUP.md#optional-line-official-account) can return individual images in a private chat.
- Keep an album in your browser, save printable sheets, and export wallpapers or images for photo widgets. Download copies before clearing browser data.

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
