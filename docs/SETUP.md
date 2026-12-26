# AI Stickies Setup Guide

Quick setup guide to get AI Stickies running.

## Prerequisites

- Bun installed (`curl -fsSL https://bun.sh/install | bash`)
- Active Supabase project
- Optional Stripe account with one-time Price IDs for paid sticker pack purchases
- An image provider credential (Gemini or Runway)
- Optional Fireworks API key for prompt optimization; templates work without it

## Step 1: Environment Variables

Create `.env.local` with:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_publishable_key
SUPABASE_SECRET_KEY=your_service_role_key

# Image generation
# Set FAL_API_KEY when using Nano Banana 3.
IMAGE_PROVIDER=nano-banana-3
FAL_API_KEY=
RUNWAY_API_KEY=your_runway_key
RUNWAY_IMAGE_ROUTER_ID=your_router_uuid
RUNWAY_IMAGE_ROUTER_SLUG=ai-stickies-images-v1
FIREWORKS_API_KEY=your_optional_fireworks_key

# Stripe
STRIPE_SECRET_KEY=your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=your_endpoint_signing_secret
STRIPE_STICKER_PACK_PRICE_ID=your_one_time_price_id
CRON_SECRET=your_cron_secret

# App Config (optional, has defaults)
NEXT_PUBLIC_APP_URL=http://localhost:3000
SESSION_MAX_GENERATIONS=10
SESSION_TTL_DAYS=1
MAX_UPLOAD_SIZE_MB=10
STICKER_WIDTH=370
STICKER_HEIGHT=320
STICKER_MAX_SIZE_KB=300
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=100
```

## Step 2: Install Dependencies

```bash
bun install
```

## Step 3: Setup Supabase

### Option A: Automatic Setup (Recommended)

```bash
bun scripts/setup-supabase.ts
```

Then run migrations via Supabase CLI:

```bash
bun scripts/run-migrations.ts --linked
```

The Supabase project must be active. If `bun scripts/verify-setup.ts` reports that the Supabase host cannot resolve, check the project status in the Supabase dashboard or with:

```bash
supabase projects list
```

### Email sign-in

Use the existing AI Stickies project. Configure a verified SMTP sender and set the site URL to `https://aistickies.com`. Allow the callback URL `https://aistickies.com/auth/callback` and its query string variant `https://aistickies.com/auth/callback?**` so a sign-in returns to the selected style. Use [the template](../supabase/templates/sign-in.html) for both new user confirmations and magic links. It includes a code to enter without leaving LINE’s browser.

After verifying delivery, set `NEXT_PUBLIC_EMAIL_SIGN_IN=code` and rebuild. The `link` value supports a link-only template. A production build defaults to `off`, keeping sign-in and new sales unavailable while free sticker creation and existing order fulfillment continue. Development defaults to `link`.

### Local database

Run `supabase start` from this checkout to apply the full migration chain to a local database. Use the local API URL and keys reported by `supabase status` when testing the app. The migrations create both private storage buckets.

For an existing deployment, drain active generation requests before applying the release workflow migration. The migration preserves complete packs and refunds interrupted work.

## Step 4: Verify Setup

```bash
bun scripts/verify-setup.ts
bun scripts/test-providers.ts
```

Should show all checks passing.

You can also run the production checks together:

```bash
bun run verify:production
```

Before merging a pull request, run the full check on the Mac mini and wait for the Vercel preview build to pass. The repository does not use GitHub Actions. On a new machine, first run `bunx --bun playwright install chromium webkit`. Without `--bun`, this Playwright version hangs while unpacking browsers on Node 26.

```bash
bun run ci
```

### Configure the $9.99 pack purchase

A customer chooses one preview and pays USD 9.99 for ten stickers in that style. The webhook and the order page can each confirm a paid Checkout Session. Both use the same database transaction to queue one job. A browser redirect alone never authorizes generation.

1. Use the existing Side Projects Stripe account (`acct_1EIUJTIBnfILku1P`). Its live AI Stickies one-time price is `price_1UlONKIBnfILku1PiCnTkCau`. Use a corresponding sandbox price for local checkout tests.
2. Point a Stripe webhook at `https://aistickies.com/api/stripe/webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`.
3. Set `STRIPE_STICKER_PACK_PRICE_ID`, `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in Vercel Production. Store the two secrets as sensitive values. For a restricted key, grant Checkout Sessions write and Payment Intents read so the app can resume checkout. The price verifier also reads Prices and Products. To import the existing live account with a managed credential, use [Stripe for Vercel](https://vercel.com/ohong-projects/~/integrations/stripe).
4. Set `STRIPE_SUPPORT_EMAIL` to the account’s customer support address. Only signed-in buyers with a failed order see a link to it. The buyer reviews and sends the request in their email app.
5. Set `CRON_SECRET` for scheduled worker recovery and cleanup. Redeploy to load the settings. Run `VERCEL_ENV=production bun run verify:payments` to verify the live price. Workers recover unattended jobs every five minutes. Cleanup runs daily.

Use an existing hosted development database and the Stripe sandbox for test purchases. Production uses the existing AI Stickies Supabase project (`gyzryqugrswegbtrokzi`).

### Optional LINE Official Account

Sticker editing, photo cutouts, PNG sharing, printing and [Creators Market ZIPs](./LINE_SPECS.md) work without a channel. The optional transfer sends a custom PNG in a private chat using the [Messaging API](https://developers.line.biz/en/docs/messaging-api/sending-messages/). LINE's [sticker definitions](https://developers.line.biz/en/docs/messaging-api/sticker-list/) accept listed IDs. Publishing a new set requires Creators Market review.

1. In the existing LINE Official Account, enable Messaging API access. Set the server variables `LINE_BOT_ID` (including the leading @), `LINE_CHANNEL_SECRET` and `LINE_CHANNEL_ACCESS_TOKEN`. Also set the server-only `CRON_SECRET`. The interface shows transfers only when the three LINE values and the cleanup secret are present.
2. Deploy and set the channel's webhook URL to `https://aistickies.com/api/line/webhook`. Verify the URL, enable webhooks and [webhook redelivery](https://developers.line.biz/en/docs/messaging-api/receiving-messages/#webhook-redelivery), and check existing automatic replies. Use a dedicated destination if the account already has a webhook.
3. Confirm the scheduled request to `/api/cron/cleanup-sessions` succeeds with HTTP 200 using the configured bearer secret. Keep scheduled cleanup enabled. The handoff uses the existing private uploads bucket and pending upload cleanup. The one-time code expires after 15 minutes. On pickup, LINE receives URLs valid for 20 minutes. Never log code contents, signed URLs or webhook payloads.
4. In a private chat, test the transfer on a device. Send the prefilled message to the account and check that the PNG arrives. Exercise expired codes and verify that a group chat cannot redeem a code. Local tests use a simulated transport and send no messages.

## Step 5: Start Dev Server

```bash
bun run dev
```

Visit http://localhost:3000

## Troubleshooting

### "Error loading create page"

**Cause**: Browser cache serving old JavaScript bundle

**Fix**:
1. Open DevTools (F12)
2. Application → Clear storage → Clear site data
3. Or use incognito window
4. Hard refresh (Cmd+Shift+R / Ctrl+Shift+R)

### "Failed to fetch generation"

**Cause**: Database tables don't exist

**Fix**: Run migrations (Step 3)

### "Supabase URL is not reachable"

**Cause**: The Supabase URL is wrong, DNS is failing, or the project is paused/inactive.

**Fix**:
1. Confirm `NEXT_PUBLIC_SUPABASE_URL` matches the dashboard API URL.
2. Confirm the project is active in Supabase.
3. Rerun `bun scripts/verify-setup.ts`.

### Checkout is unavailable

Check that the Stripe key, price and webhook secret all belong to the same account and mode. Run `bun run verify:payments` to check the price.

### "Upload failed"

**Cause**: Storage buckets not created

**Fix**: Run `bun scripts/setup-supabase.ts`

### "Rate limit exceeded"

**Cause**: AI provider rate limits

**Fix**: Wait for capacity and try again. Only confirmed internal failures retry once.

## Testing the Full Flow

1. Open `/en`, `/zh-TW` or `/ja`. Choose **Make your stickers**.
2. Choose **Try this photo instead** to test real sample previews without using the image provider. Pick a style, add a message and save the PNG. On a phone with file sharing, choose **Share** and then LINE.
3. To test generation, open `/create?new=1`, upload a photo and choose **Preview my stickers**. This submits up to five paid provider requests.
4. Reopen **My stickers** in the same browser. Check the preview and its thumbnail.
5. With sign-in and Stripe sandbox checkout configured, choose one style, sign in, pay the $9.99 test price and download the ten-sticker ZIP.
6. To test publishing, use a disposable local pack. Unpublish it and check that its page, images and ZIP are unavailable in a new browser session.

## Next Steps

- See `docs/BUILD_PLAN.md` for architecture details
- See `docs/LINE_SPECS.md` for LINE requirements
- Check `docs/TESTING.md` for test scenarios

## Nano Banana 3

Set `IMAGE_PROVIDER=nano-banana-3` and the project’s `FAL_API_KEY` in the server environment. Apply the image-provider migration before deployment. Each job records its provider when it starts, so in-flight jobs resume with their original provider after a configuration change.

Submit one [fal Nano Banana 3](https://fal.ai/models/google/nano-banana-3/edit/api) request per slot with a bounded reference, 1K transparent PNG output and minimal thinking. Text-only jobs use the base endpoint. Workers persist the fal request ID and poll it without resubmitting. The response reports USD in `usage.cost`. Drain pending Google jobs before switching because their IDs cannot be resumed through fal. No Google API key is required.

Run `IMAGE_PROVIDER=nano-banana-3 bun scripts/test-providers.ts --live` to generate one sample from a bundled illustration and verify native transparency. The same script without `--live` checks local configuration without submitting an image.

## Runway budget and deployment

Create a dedicated router with `POST https://api.dev.runwayml.com/v1/routers` using your Runway bearer key and `X-Runway-Version: 2024-11-06`:

```json
{
  "slug": "ai-stickies-images-v1",
  "name": "AI Stickies images",
  "settings": {
    "schemaVersion": 1,
    "models": { "mode": "allowlist_only", "ids": ["gen4_image_turbo"] },
    "maxCreditsPerGeneration": { "image": 2 },
    "optimizeFor": "cost",
    "fallback": { "onCapacity": false }
  }
}
```

Save its UUID and slug in the server environment. The app checks the router before each submission and refuses missing or over-budget configuration. Every request produces one 1024px image. One confirmed internal task failure may retry once, for at most 4 credits ($0.04) total per image. Ambiguous network errors, timeouts, and moderation failures never trigger a paid retry. Runway never falls back to another provider automatically.

At Runway's published rate of $0.01 per credit, one image costs $0.02, five previews normally cost $0.10, and a ten-sticker pack normally costs $0.20. Worst-case confirmed-failure retries double these totals. This is image API spend, excluding optional prompt generation, hosting, storage, and tax.

`bun scripts/test-providers.ts` checks the router without billing. Add `--live` to generate and inspect one image for at most $0.04 including a confirmed-failure retry. Reference uploads are normalized below Runway's data-URI limit. Edge-connected white backgrounds are removed before PNG resizing.

For release, run `bun run ci`, set the selected provider’s variables in Vercel production, then run `vercel deploy --prod`. Verify upload, previews, authenticated pack generation, and ZIP download on the production alias. Roll back with `vercel rollback <previous-deployment-url>`; old provider credentials are not deleted automatically.

Official references: [Runway pricing](https://docs.dev.runwayml.com/guides/pricing/), [router configuration](https://docs.dev.runwayml.com/model-routers/configuration/), [routed generation](https://docs.dev.runwayml.com/model-routers/generating/).

The private `stickers` bucket must accept PNG and ZIP files up to 10 MB for pack archives. Individual stickers remain capped at 300 KB by image processing. `scripts/setup-supabase.ts` applies these bucket settings.

Run `bash scripts/verify-local-release.sh` to exercise sign-in, paid fulfillment, editing and downloads against local Supabase with signed Stripe test events and fixture images.
