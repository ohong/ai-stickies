/* eslint-disable @typescript-eslint/no-require-imports */
const { randomUUID } = require('node:crypto')
const fetchOriginal = globalThis.fetch
if (
  process.env.RUNWAY_API_KEY !== 'local-fixture' ||
  new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname !== '127.0.0.1'
) {
  throw new Error(
    'The image fixture requires local Supabase and a dummy Runway key'
  )
}
globalThis.fetch = async (input, init) => {
  const url = new URL(
    typeof input === 'string' || input instanceof URL ? input : input.url
  )
  if (url.hostname.endsWith('.stripe.com')) throw new Error('Expected the local Stripe Node transport')
  if (url.hostname !== 'api.dev.runwayml.com') return fetchOriginal(input, init)
  const model = 'gen4_image_turbo'
  if (url.pathname.startsWith('/v1/routers/'))
    return Response.json({
      slug: 'local-router',
      settings: {
        maxCreditsPerGeneration: { image: 2 },
        models: { mode: 'allowlist_only', ids: [model] },
      },
    })
  if (url.pathname === '/v1/generate/image')
    return Response.json({
      id: randomUUID(),
      routing: {
        model,
        estimatedCost: { credits: 2 },
        resolvedSettings: { priceCeiling: 2 },
      },
    })
  if (url.pathname.startsWith('/v1/tasks/'))
    return Response.json({
      status: 'SUCCEEDED',
      output: [process.env.NEXT_PUBLIC_APP_URL + '/stickers/chibi/01.png'],
    })
  throw new Error('Unexpected provider operation')
}
