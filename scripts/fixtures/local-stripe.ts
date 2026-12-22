import { createServer } from 'node:http'
import { once } from 'node:events'

export async function startStripeFixture() {
  const path = process.env.STRIPE_FIXTURE_SOCKET
  if (!path || process.env.STRIPE_SECRET_KEY !== 'sk_test_local_fixture') throw new Error('Missing Stripe fixture')
  const records = new Map<string, {
    id: string; url: string; currency: string; amount_total: number
    metadata: { app: string; order_id: string; product?: string }
    status: 'open' | 'expired' | 'complete'; payment_status: 'paid' | 'unpaid'
    mode: string; livemode: boolean; payment_intent: string | null
  }>()
  const keys = new Map<string, string>()
  const refunded = new Set<string>()
  function session(id: string) {
    const record = records.get(id)
    if (!record) throw new Error('Unknown checkout fixture')
    return record
  }
  function charge(id: string) {
    const { amount_total, currency, payment_intent } = session(id)
    return { id: 'ch_' + id, payment_intent, currency, amount: amount_total, livemode: false,
      refunded: refunded.has(id), amount_refunded: refunded.has(id) ? amount_total : 0 }
  }
  function expanded(id: string) {
    const record = session(id)
    return record.payment_intent
      ? { ...record, payment_intent: { id: record.payment_intent, latest_charge: charge(id) } }
      : record
  }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://fixture.invalid')
    const endpoint = '/v1/checkout/sessions'
    res.setHeader('content-type', 'application/json')
    try {
      if (req.headers.authorization !== 'Bearer sk_test_local_fixture') throw new Error('Wrong fixture key')
      if (req.method === 'POST' && url.pathname === endpoint) {
        let body = ''
        for await (const chunk of req) body += chunk
        const params = new URLSearchParams(body)
        const key = req.headers['idempotency-key']
        if (typeof key !== 'string' || params.get('line_items[0][quantity]') !== '1') throw new Error('Invalid checkout')
        const id = keys.get(key) ?? 'cs_test_fixture_' + keys.size
        keys.set(key, id)
        if (!records.has(id)) records.set(id, {
          id, mode: params.get('mode')!, livemode: false, status: 'open', payment_status: 'unpaid',
          payment_intent: null, url: 'https://fixture.invalid/' + id,
          currency: params.get('line_items[0][price_data][currency]')!,
          amount_total: Number(params.get('line_items[0][price_data][unit_amount]')),
          metadata: { app: params.get('metadata[app]')!, product: params.get('metadata[product]') ?? undefined,
            order_id: params.get('metadata[order_id]')! },
        })
        res.end(JSON.stringify(session(id)))
      } else if (req.method === 'GET' && url.pathname.startsWith(endpoint + '/')) {
        res.end(JSON.stringify(expanded(url.pathname.slice(endpoint.length + 1))))
      } else if (req.method === 'GET' && url.pathname === endpoint) {
        const id = url.searchParams.get('payment_intent')!.slice(3)
        res.end(JSON.stringify({ object: 'list', has_more: false, data: [expanded(id)] }))
      } else if (req.method === 'GET' && url.pathname === '/v1/refunds') {
        const id = url.searchParams.get('charge')!.slice(3)
        const payment = charge(id)
        const data = payment.refunded ? [{ id: 're_' + id, status: 'succeeded', charge: payment.id,
          amount: payment.amount, currency: payment.currency }] : []
        res.end(JSON.stringify({ object: 'list', has_more: false, data }))
      } else throw new Error('Unexpected Stripe request')
    } catch (error) {
      console.error('Stripe fixture rejected request', req.method, url.pathname, error instanceof Error ? error.message : 'unknown')
      res.writeHead(404).end(JSON.stringify({ error: { message: 'Unknown Stripe fixture request' } }))
    }
  })
  server.listen(path)
  await once(server, 'listening')
  server.unref()
  return {
    checkout(url: string, product: string, currency: string, amount: number) {
      const record = session(new URL(url).pathname.slice(1))
      if ((record.metadata.product ?? 'legacy') !== product || record.currency !== currency || record.amount_total !== amount)
        throw new Error('Incorrect Stripe checkout terms')
      return record
    },
    pay(id: string) {
      if (session(id).status !== 'open') throw new Error('Only open sessions may be paid')
      return Object.assign(session(id), { status: 'complete', payment_status: 'paid', payment_intent: 'pi_' + id })
    },
    refund(id: string) {
      if (session(id).payment_status !== 'paid') throw new Error('Cannot refund an unpaid session')
      refunded.add(id)
      return charge(id)
    },
    close: () => server.close(),
  }
}
