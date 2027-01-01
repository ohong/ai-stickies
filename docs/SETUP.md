# AI Stickies Setup Guide

Quick setup guide to get AI Stickies running.

## Prerequisites

- Bun installed (`curl -fsSL https://bun.sh/install | bash`)
- Active Supabase project
- Optional Stripe account for one-time sticker pack purchases
- An image provider credential (fal or Runway)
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
STRIPE_SUPPORT_EMAIL=
# Only needed to resume pre-catalog checkout attempts.
STRIPE_STICKER_PACK_PRICE_ID=
NEXT_PUBLIC_EMAIL_SIGN_IN=off
NEXT_PUBLIC_LINE_LIFF_ID=
CRON_SECRET=your_cron_secret

# App Config (optional, has defaults)
NEXT_PUBLIC_APP_URL=http://localhost:3000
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

### Hosted database

Use the existing AI Stickies project. Check that the linked project and the server URL refer to the intended environment. The private `uploads` and `stickers` buckets already exist on an established installation. Only use `bun scripts/setup-supabase.ts` to initialize missing buckets.

```bash
supabase migration list --linked
supabase db push --linked --include-all --dry-run
```

Check the pending list before running `bun scripts/run-migrations.ts --linked`. This invokes the Supabase CLI and includes every unapplied migration. Do not run it against production for a PR preview.

The Supabase project must be active. If `bun scripts/verify-setup.ts` reports that the Supabase host cannot resolve, check the project status in the Supabase dashboard or with:

```bash
supabase projects list
```

### Email sign-in

Use the existing AI Stickies project. Configure a verified SMTP sender and set the site URL to `https://aistickies.com`. Allow the callback URL `https://aistickies.com/auth/callback` and its query string variant `https://aistickies.com/auth/callback?**` so a sign-in returns to the selected style. Use [the template](../supabase/templates/sign-in.html) for both new user confirmations and magic links. It includes a code to enter without leaving LINE’s browser.

After verifying delivery, set `NEXT_PUBLIC_EMAIL_SIGN_IN=code` and rebuild. The `link` value supports a link-only template. A production build defaults to `off`, keeping sign-in and new sales unavailable while free sticker creation and existing order fulfillment continue. Development defaults to `link`.

### Image capacity and deployment

Apply the pack products and image budget migrations together before enabling the new checkout. Drain ongoing generation before deployment. Keep the matching server code and database functions together during rollbacks.

The `image_budget` row defaults to USD 5 per UTC day for free previews, USD 50 for paid work, and 12 concurrent requests. These are application admission limits. Provider billing may differ from estimates. Each signed-in account or anonymous browser session gets one free AI portrait per rolling 24 hours. Signing in merges guest usage into the account. Failed previews release the allowance. A signed-in user can reuse an existing portrait without another image request. Paid pack generation and included redraws do not reduce this allowance. The database enforces it for existing and new sessions. New checkout reserves the pack and redraw allowance before Stripe opens. An exhausted budget defers further work to the UTC reset. Keep the scheduled worker and cleanup routes enabled.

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

### Configure paid sticker packs

Follow [Checkout and account recovery](./CHECKOUT.md) for SMTP, callback URLs, Stripe permissions, webhook event types, refund handling and sandbox checks. Use the hosted development database and Stripe sandbox for test purchases. Production uses the AI Stickies Supabase project (`gyzryqugrswegbtrokzi`) and Side Projects Stripe account (`acct_1EIUJTIBnfILku1P`).

| Pack | Stickers | Redraws | English and Thai | Japanese | Traditional Chinese |
| --- | ---: | ---: | ---: | ---: | ---: |
| Personal | 8 | 1 | US$3.99 | ¥500 | NT$99 |
| Animated | 8 | 2 | US$6.99 | ¥900 | NT$179 |
| Deluxe | 24 | 3 | US$9.99 | ¥1,480 | NT$249 |

The server supplies inline prices. Keep the original production price `price_1UlONKIBnfILku1PiCnTkCau` configured only for retries of legacy ten-sticker checkouts. New sales require a signed-in account and an available generation budget. Webhook delivery and reopening the order can each confirm a payment. A redirect alone never authorizes generation.

### LINE sharing

See [LINE integration](./LINE_INTEGRATION.md) for LIFF setup, device checks and temporary image retention.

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

Check that sign-in is enabled and the Stripe key and webhook secret belong to the same account and mode. Run `bun run verify:payments` to check read access and print local prices. Check the daily image budget if the app reports a capacity limit.

### "Upload failed"

**Cause**: Storage buckets not created

**Fix**: Run `bun scripts/setup-supabase.ts`

### "Rate limit exceeded"

**Cause**: AI provider rate limits

**Fix**: Wait for capacity and try again. Only confirmed internal failures retry once.

## Testing the Full Flow

1. Open `/en`, `/zh-TW`, `/th` or `/ja`. Choose **Make your stickers**.
2. Choose **Try this photo instead** to test real sample previews without using the image provider. Pick a style, add a message and save the PNG. On a phone with file sharing, choose **Share** and then LINE.
3. To test generation, open `/create?new=1`, upload a photo and choose **Preview my stickers**. This requests one provider image and can incur a charge.
4. Reopen **My stickers** in the same browser. Check the preview and its thumbnail.
5. With sign-in and Stripe sandbox checkout configured, choose a product, sign in, verify the regional price, complete a sandbox payment and download the eight- or 24-sticker ZIP.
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

At Runway's published rate of $0.01 per credit, one preview costs $0.02, eight images normally cost $0.16 and 24 images normally cost $0.48 before redraws. Worst-case confirmed-failure retries double these totals. This is image API spend, excluding optional prompt generation, hosting, storage, and tax.

`bun scripts/test-providers.ts` checks the router without billing. Add `--live` to generate and inspect one image for at most $0.04 including a confirmed-failure retry. Reference uploads are normalized below Runway's data-URI limit. Edge-connected white backgrounds are removed before PNG resizing.

For release, run `bun run ci`, set the selected provider’s variables in Vercel production, then run `vercel deploy --prod`. Verify upload, previews, authenticated pack generation, and ZIP download on the production alias. Roll back with `vercel rollback <previous-deployment-url>`; old provider credentials are not deleted automatically.

Official references: [Runway pricing](https://docs.dev.runwayml.com/guides/pricing/), [router configuration](https://docs.dev.runwayml.com/model-routers/configuration/), [routed generation](https://docs.dev.runwayml.com/model-routers/generating/).

The private `stickers` bucket must accept PNG and ZIP files up to 10 MB for pack archives. Individual stickers remain capped at 300 KB by image processing. `scripts/setup-supabase.ts` applies these bucket settings.

Before a release that changes sign-in, payments or fulfillment, run `bash scripts/verify-local-release.sh` separately against disposable local Supabase data. It covers sign-in, legacy and current entitlements, refund revocation, editing and downloads using signed Stripe fixtures and simulated images.
