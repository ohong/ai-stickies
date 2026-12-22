/* eslint-disable @typescript-eslint/no-require-imports */
const https = require('node:https')
const http = require('node:http')
const socketPath = process.env.STRIPE_FIXTURE_SOCKET
if (!socketPath || process.env.STRIPE_SECRET_KEY !== 'sk_test_local_fixture' ||
    process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:55341') {
  throw new Error('Stripe fixture requires a dummy key and local Supabase')
}

// Intercept the installed Stripe SDK's Node transport before any DNS lookup.
// Use a private Unix socket shared with the release runner, never a real host.
const original = https.request
https.request = function (options, ...args) {
  const host = options.hostname || options.host
  if (host !== 'api.stripe.com') return original.call(this, options, ...args)
  const { method, path, headers } = options
  const request = http.request({ socketPath, method, path, headers, agent: false }, ...args)
  // Stripe waits for the TLS handshake before writing its request body.
  request.once('socket', socket => socket.once('connect', () => socket.emit('secureConnect')))
  return request
}
