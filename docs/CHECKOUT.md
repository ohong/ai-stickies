# Paid sticker packs

Keep `NEXT_PUBLIC_EMAIL_SIGN_IN=off` until a production sender, callback URLs and payment recovery have been tested. Changing this public flag requires a rebuild. Existing paid orders and webhook deliveries can still be processed while sales are disabled.

## Email and account recovery

1. Configure [Supabase passwordless email](https://supabase.com/docs/guides/auth/auth-email-passwordless) with an authenticated SMTP sender. Apply [the email template](../supabase/templates/sign-in.html) to both new account confirmations and magic links. Keep the code and link in both templates.
2. Set the site URL to the canonical HTTPS origin in `NEXT_PUBLIC_APP_URL`. Allow that origin's exact `/auth/callback` path and query variant `/auth/callback?**` under [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls). Use separate nonproduction origins for testing.
3. Use `NEXT_PUBLIC_EMAIL_SIGN_IN=code` for the supplied template. Use `link` only for link-only templates. Open links in the browser where the preview was created. Code entry in that browser also works when reading email on a different device.
4. Check new and returning accounts in a sandbox. Both methods must restore the anonymous preview and the selected product, style and locale. A failed session merge should offer a restore action without another email.

## Stripe and fulfillment

Apply the pack products and image budget migrations together with their matching application release. The reservation and fulfillment RPC signatures change. Pause sales during rollout and check for outstanding webhook retries afterwards.

Checkout also checks the image credentials for the active provider and any provider pinned to the order. This detects missing configuration. Verify access, billing limits and the router separately before enabling sales.

Configure a restricted Stripe key in `STRIPE_SECRET_KEY` with Checkout Sessions write access and read access to Payment Intents, Charges and Refunds. Configure a signed endpoint at `/api/stripe/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`, `refund.created` and `refund.updated`. Set `STRIPE_WEBHOOK_SECRET` from this endpoint, `STRIPE_SUPPORT_EMAIL` for failed orders and `CRON_SECRET` for worker recovery. Match sandbox keys to development or preview and live keys to production.

The server uses Stripe [inline prices](https://docs.stripe.com/products-prices/manage-prices#inline-prices) and disables adaptive pricing. English and Thai use USD, Japanese uses JPY and Traditional Chinese uses TWD. These are [Stripe amounts in minor units](https://docs.stripe.com/currencies#minor-units).

| Product | Stickers | Redraws | USD | JPY | TWD |
| --- | ---: | ---: | ---: | ---: | ---: |
| Personal | 8 | 1 | 399 | 500 | 9900 |
| Animated | 8 | 2 | 699 | 900 | 17900 |
| Deluxe | 24 | 3 | 999 | 1480 | 24900 |

A redraw that fails before a provider submission is reserved returns its allowance. A submission that may have crossed the paid API boundary still counts, even when the provider did not return a task ID. Check the ledger before offering a manual remedy.

Keep the old `STRIPE_STICKER_PACK_PRICE_ID` while legacy creation retries are possible. Legacy checkouts have no product metadata and buy ten stickers with one redraw for USD 9.99. The same USD amount also buys Deluxe, so the database checks product, currency, amount and session ID under a row lock before queuing a single job. Changes to prices require preserving outstanding orders in both the catalog validator and the database constraints.

An open session resumes at its saved price. A replacement can open after expiration or a confirmed failed payment. A [completed Checkout Session](https://docs.stripe.com/api/checkout/sessions/object) can still be processing. The app requires a closed unpaid session, zero received funds and either a [canceled PaymentIntent](https://docs.stripe.com/payments/paymentintents/lifecycle) or a failed latest charge with the intent awaiting a new payment method. A checkout attempt interrupted before binding must resume with its original terms. Delayed payments wait for [Stripe confirmation](https://docs.stripe.com/checkout/fulfillment). For failed paid work, retry the existing job where offered. Otherwise use support to investigate the original payment before issuing any manual refund.

## Refunds

A full refund is a separate operator action in Stripe. The app never initiates a refund. The webhook resolves the PaymentIntent to the Checkout Session and sums successful refunds on its charge. Pending refunds and partial totals leave the order accessible. A full settled refund marks the order refunded, invalidates outstanding worker leases, disables retries, hides the pack and removes it from public sharing. A replayed payment cannot restore it.

If a webhook was missed, reopening a completed order checks its latest charge. During active generation, refund events drive revocation. Monitor failed webhook deliveries and replay them once access is restored. Previously issued signed URLs remain usable until their expiry. Already saved files and work submitted to the provider cannot be recalled.

## Verification

`bun run verify:payments` checks environment configuration and Stripe Checkout read access and prints the local catalog. It does not create sessions or verify delivery. In a sandbox, check the hosted amount, cancel and resume, complete payment, then return with the webhook delayed and replay the signed event. Verify that the pack appears once with the correct sticker count and redraw allowance. The separate `bash scripts/verify-local-release.sh` check uses disposable database rows, simulated provider images and signed fixture events.
