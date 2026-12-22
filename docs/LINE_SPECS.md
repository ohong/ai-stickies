# LINE Sticker Specs

**Source**: [creator.line.me/en/guideline/sticker](https://creator.line.me/en/guideline/sticker/)

## Image Requirements

| Asset | Dimensions | Max Size | Notes |
|-------|------------|----------|-------|
| Stickers | ≤370×320px | 1MB | 8/16/24/32/40 per pack |
| Main | 240×240px | 1MB | Required (1) |
| Tab | 96×74px | 1MB | Required (1) |

**Technical**:
- PNG only, RGB, min 72dpi
- **Transparent background required**
- **10px margin** between content and image edge
- Width/height must be **even numbers** (for auto-resize)
- ZIP limit: 60MB

## Design Guidelines

**Required**:
- Designs suited for **daily conversations/messaging**
- **Clear, easily understood** expressions
- Expressive poses visible at small sizes
- Character should be centered and fill frame

**Avoid**:
- Non-communicative content (objects/scenery alone)
- Poor visibility (elongated/full-body figures too small)
- Minimal variety (monochromatic or number-only sets)
- Offensive, violent, sexual, or nationalist content

## Prohibited Content

- Advertisements or corporate logos
- Requests for personal data/IDs
- References to other internet services/messaging apps
- Copyrighted characters (without license)
- Real people (without permission)

## Text Limits

| Field | Limit |
|-------|-------|
| Title | 40 chars |
| Description | 160 chars |
| Creator | 50 chars |
| Copyright | 50 chars |

*Asian characters count as 2*

## ZIP Structure

```
pack.zip
├── main.png      (240×240)
├── tab.png       (96×74)
├── 01.png        (≤370×320)
├── 02.png
└── ...
```

## Export from AI Stickies

Use **Make 8 replies** under a photo cutout or AI drawing. Edit the captions or themes, then choose **LINE ZIP**. To combine designs, use **Keep in album**, open **My album**, and select 8, 16, 24, 32 or 40 items in order. The first item supplies the cover and chat icon. Clear browser data only after downloading your work.

The Personal and Animated products each include eight reactions. Deluxe includes 24. Select 8, 16 or 24 available stickers in the marketplace export. With a legacy ten-sticker order, select eight for LINE. The full download for personal use includes metadata and cannot be submitted as a LINE set.

For the Animated product, **Animated LINE ZIP** builds a separate [animated sticker archive](https://creator.line.me/en/guideline/animationsticker/). It contains eight transparent 320 × 270 APNGs, a 240 × 240 animated cover, and a static 96 × 74 chat tab. The initial frame shows the complete reply. Standard ZIP and gift exports contain still images.

AI Stickies requests [transparent PNGs from Nano Banana 3](https://ai.google.dev/gemini-api/docs/models/gemini-nano-banana-3). The export pipeline checks visible and transparent pixels, preserves native alpha and limits individual stickers to 300 KB. Camera photos use a separate on-device cutout. For older flat backgrounds, only pixels connected to the outer edge are removed.

For standalone images, see [LINE transfers and the in-app library](LINE_INTEGRATION.md). For the native sticker keyboard, submit the ZIP for review through [LINE Creators Market](https://creator.line.me/en/howto/). LINE controls approval. Sharing a PNG or receiving it through the [Messaging API](https://developers.line.biz/en/docs/messaging-api/message-types/#image-message) delivers an image in chat. It does not install a sticker pack.
