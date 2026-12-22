# Share images in LINE

`/line` reads the same IndexedDB album as `/collection` in the current browser. LINE, Safari, Chrome and installed web apps may have separate storage. Clearing browser data can remove favorites and images. Use **Keep in album** inside LINE to retain a transferred image there. Sending an image leaves the native sticker tray unchanged.

## Enable LIFF

1. In the [LINE Developers Console](https://developers.line.biz/console/), use a LINE Login channel and [add a LIFF app](https://developers.line.biz/en/docs/liff/registering-liff-apps/) with **Full** size and endpoint `https://<app-host>/line`. Enable **Share target picker** on the LIFF tab and accept the terms. The app does not read profiles or use `chat_message.write`.
2. Set `NEXT_PUBLIC_LINE_LIFF_ID` to the issued LIFF ID at build time. Configure the existing server-only `CRON_SECRET`, scheduled cleanup at `/api/cron/cleanup-sessions`, private Supabase uploads bucket and existing `pending_uploads` migration. Signed Storage URLs must be HTTPS and readable by LINE. Keep query strings out of monitoring and logs on this route. The [LIFF redirect](https://developers.line.biz/en/docs/liff/opening-liff-app/) can contain credentials or a one-time pickup code.
3. Run `bun scripts/verify-setup.ts --line` with the target environment. Check the printed endpoint against the console. The check reads the schema and bucket settings. It cannot verify channel ownership, picker settings or delivery.
4. Open `https://liff.line.me/<LIFF-ID>` on a phone with a channel tester account. Use this same URL for a shortcut in an Official Account rich menu. Verify access with testers before publishing the LINE Login channel for general users. Publishing and rich menu changes are separate operator actions.
5. Select a saved image or use **Prepare for LINE** in the studio and tap **Open LINE**. Confirm that the intended image appears. Tap **Choose chats in LINE**, cancel, then retry with a consenting test recipient. Check the preview and original image in the receiving chat. Validate iOS and Android separately. Do not infer delivery from a closed picker.

The [LIFF SDK](https://developers.line.biz/en/docs/liff/developing-liff-apps/) loads only on the library route. The [share target picker](https://developers.line.biz/en/reference/liff/#share-target-picker) requires a logged-in user and platform support. The user selects recipients in LINE. The app never receives their identities. Outside supported clients use device sharing, save, or the optional Official Account transfer. That transfer requires its own Messaging API credentials (`LINE_BOT_ID`, `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN`) and webhook at `/api/line/webhook`.

## Transfer lifetime

For single-image sharing, only the finished PNG is uploaded on request. The server validates and processes it and creates a smaller preview. A browser-to-LINE launch link carries a bearer code valid for one pickup within 15 minutes. Anyone with the link can use it first. The app removes the pickup query after SDK initialization. A directly prepared image inside LIFF skips the launch link. Both paths use signed URLs valid for 20 minutes. Anyone holding a signed URL can read it until expiry. The scheduled cleanup job removes temporary objects on its next run after their retention deadline. Copies saved in LINE or on a device persist independently.

## Import eight stickers together

For a set, the browser sends one 1480 × 640 RGBA PNG containing four columns and two rows of 370 × 320 stickers. The server accepts up to 3.75 MiB, checks every cell for visible artwork and transparency, and re-encodes the pixels without metadata. It stores one private object in the same cleanup queue. No bot message or preview is generated.

Send the PNG to `POST /api/line/liff?sheet` with `Content-Type: image/png`. The returned `set-` code expires in 15 minutes. Redeem it once via `POST /api/line/liff` with the code as the `text/plain` body. The returned `sheetUrl` is a bearer link valid for five minutes. Keep both links private. Each response includes `expiresAt` in Unix milliseconds. The library splits the image locally. Test a full set on both mobile platforms, including saving and reopening it in LINE and confirming the launch link cannot be used again.

If the landing page opens in a browser outside LINE, it asks where to open the transfer before redeeming the one-time code. If the signed download fails, **Retry download** reuses its URL in memory until expiry. Save the selection before leaving. Closing the page or clearing the browser removes any unsaved copy. If local storage fails, download the selected files or start another handoff in the original browser.

## Local fixtures

Run these separately. The browser test requires a fresh test server with the same fixture ID. Tests intercept the SDK and network calls and do not establish live LINE delivery.

```sh
bun run vitest run src/__tests__/api/line.route.test.ts
NEXT_PUBLIC_LINE_LIFF_ID=1234567890-Fixture bun run test:e2e e2e/line-liff.spec.ts e2e/line-sheet.spec.ts --workers=1
```
