# AI Stickies

Turn a photo into eight editable stickers for LINE. Try a [sample pack](https://aistickies.com/create/styles?example=garden&set=1) or [cut out a photo](https://aistickies.com/create/instant) on your device. Switch between English, Traditional Chinese, Japanese and Thai. Add your own words to daily messages, family jokes, birthdays and seasonal greetings.

- Use all 100 themes for free and try one AI portrait per rolling day. Choose a [one-time pack](docs/CHECKOUT.md) to get eight distinct poses, eight editable animations or 24 illustrations. Existing ten-sticker orders keep their original terms.
- Share transparent images in LINE or prepare a set for [LINE Creators Market](docs/LINE_SPECS.md). [Set up LIFF](docs/LINE_INTEGRATION.md) to open individual images or a set of eight in the LINE browser. LINE controls review and installation in its sticker keyboard.
- Keep an album in your browser, make a gift file, save printable sheets, and export wallpapers. Download copies before clearing browser data. Signed-in users can reuse their saved AI characters.

## Run locally

Run `bun install --frozen-lockfile` and `bun run dev`, then open [localhost:3000](http://localhost:3000). Without service credentials, use the photo cutout editor, sample sets and browser album. The three Supabase settings enable the online library. Add the selected image provider’s credentials for AI portraits. See [setup](docs/SETUP.md) before enabling sales.

## Tech Stack

- **Frontend:** Next.js 16, React 19, TypeScript, Tailwind CSS 4
- **Backend:** Supabase (PostgreSQL + private upload and sticker storage served through signed URLs)
- **Image Generation:** Nano Banana 3 through fal. Developers can also select Runway Gen-4 Image Turbo. See [provider setup and costs](docs/SETUP.md).
- **Prompt Optimization:** Fireworks AI
- **Payments:** Stripe Checkout for individual sticker pack orders
- **Package Manager:** Bun
- **Testing:** Vitest unit tests and Playwright E2E tests
- **Deployment:** Vercel

## Status

See the [roadmap](ROADMAP.md) and [setup and release checks](docs/SETUP.md) for the current purchase and generation flow. The [original product spec](docs/specs.md) and [July 2026 implementation audit](docs/audit-2026-07-06.md) record earlier versions.
