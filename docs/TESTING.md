# Testing AI Stickies

Use [the setup guide](SETUP.md) for hosted development credentials, private storage, migrations and Stripe test mode. The [checkout guide](CHECKOUT.md) describes the current prices and legacy orders. The [generation budget](GENERATION_BUDGET.md) explains the difference between a personal quota and the shared daily allowance.

## Focused checks

Run these one at a time. The browser tests below use fixtures for paid actions. Keep real customer data and payment credentials out of fixtures and test reports.

```sh
bun x vitest run src/__tests__/api/generation.route.test.ts src/__tests__/api/preview.route.test.ts src/__tests__/api/characters.route.test.ts --maxWorkers=1
bun x playwright test e2e/characters.spec.ts e2e/thai.spec.ts --project=chromium --workers=1
bun x playwright test e2e/pricing-flow.spec.ts e2e/paid-results.spec.ts e2e/animated-pack.spec.ts --project=chromium --workers=1
```

Repeat the affected browser checks with `--project=mobile-safari` and `--project=mobile-android`. These use iPhone WebKit and Pixel Chromium emulation. Run `bash scripts/verify-local-release.sh` separately to exercise the API and private storage against disposable local test data, including simultaneous claims on a one-time LINE transfer and expired file cleanup. Live provider generation, hosted Stripe checkout and LINE sending still need real accounts and devices. A live AI request can incur provider charges even when the customer sees a free preview.

## Photo and free replies

1. Start at `/create/instant` with a sample. Adjust the cutout, erase and restore an edge, then undo. Confirm the browser makes no photo upload. Open **Make 8 replies**, edit a caption and theme, and keep the set in the album.
2. For an authorized AI integration check, open `/create?new=1` and upload a JPG, PNG or WebP within the configured size limit. Check that an invalid file and an oversized file each show an actionable error and allow another selection. A custom style description is optional.
3. Choose an art style and select **Preview my stickers**. Verify one portrait appears at `/create/styles?generationId=…`. Match the generation ID to one original style preview and its private storage object. The sample gallery and older generations can show multiple styles.
4. With checkout enabled, choose Thai reply text in an English interface. Pick Family, edit one line and clear another. Verify the free editor opens with the same language, set, edited text and wordless sticker. Switch sets and languages, then switch back. Confirm the edits survive closing and reopening the dialog.
5. Sign in and open **My stickers** followed by **My characters**. Reuse a portrait with a new set. Verify the new generation references the original image, creates no additional portrait job and leaves the original captions unchanged. An unrelated account must never see the portrait or its captions.

## Orders and recovery

Check the one-time prices against the [catalog](SETUP.md) in English and Thai (USD), Japanese (JPY) and Traditional Chinese (TWD). Confirm the product, total, currency and redraw allowance before paying.

| Product | Stickers | Included redraws |
| --- | ---: | ---: |
| Personal | 8 | 1 |
| Animated | 8 | 2 |
| Deluxe | 24 | 3 |

- Cancel and return to the selection. Reopen an existing checkout and confirm its original product and amount. Check sign-in returns to the intended generation. A retried request or duplicate webhook must never produce another charge or duplicate pack.
- Confirm that a pending payment shows a status check. A completed payment resumes through **My stickers**. Verify the pack has the purchased number of distinct reactions, including the first eight personalized captions.
- Check that editing a caption preserves the drawing. Redraw a sticker and verify the remaining allowance updates. When exhausted, redraw must be unavailable.
- Simulate failed and paused jobs with fixtures. An incomplete pack must not appear ready. Check the retry or support route for failures and the displayed automatic resume time for a budget pause. Confirm no second payment is requested.
- Confirm old ten-sticker orders still open with their original terms. Use a separate Deluxe order to check that the same USD amount delivers 24 stickers.

## Downloads and sharing

- Verify each static sticker is a readable transparent PNG within 370 × 320 pixels and 300 KB. Check the cutout, visible edges, Thai tone marks and text legibility on light and dark backgrounds.
- Open the ordinary download and check its sticker count against the purchase. For a [LINE submission ZIP](LINE_SPECS.md), verify numbered PNGs, `main.png` and `tab.png` at the archive root. Check all available selection sizes, including 8, 16 and 24 for Deluxe. A ten-sticker legacy pack exports eight for LINE.
- For Animated, change an effect and replay the result. Inspect the animated ZIP independently of the static export. A chat app may show only the first frame.
- Verify that the browser album survives a reload. Download copies before clearing browser data. Test one-time pickup separately using the [LINE integration checklist](LINE_INTEGRATION.md).

## Limits, access and accessibility

Check the individual preview limit and shared budget independently. A full daily allocation should show when drawing reopens and still offer local cutouts. Verify that an interrupted submission reuses its request ID. Do not force failures by replacing live credentials.

Check all four site languages after reload and browser Back. Test keyboard navigation, visible focus, dialog dismissal, screen-reader labels and error announcements. Check narrow phone widths for clipping, especially in the checkout panel, language selector and reply sets. Record actual timings for the selected provider and pack size separately from simulated tests.
