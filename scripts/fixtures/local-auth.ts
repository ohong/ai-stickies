export async function localMagicLink(email: string): Promise<string> {
  const inbox = 'http://127.0.0.1:55344/api/v1'
  for (let i = 0; i < 20; i++) {
    const response = await fetch(inbox + '/messages')
    const { messages } = (await response.json()) as {
      messages: { ID: string; To: { Address: string }[] }[]
    }
    const message = messages.find((m) => m.To.some((t) => t.Address === email))
    if (message) {
      const detail = await (
        await fetch(inbox + '/message/' + message.ID)
      ).json()
      if (!/>\s*\d{6,10}\s*</.test(detail.HTML) || !detail.HTML.includes('AI Stickies')) {
        throw new Error('Local sign-in template did not include an email code')
      }
      const link = String(detail.HTML).match(
        /href="([^"]*\/auth\/v1\/verify[^"]*)"/
      )?.[1]
      if (!link) throw new Error('Missing confirmation link in local email')
      const url = new URL(link.replaceAll('&amp;', '&'))
      if (url.origin !== 'http://127.0.0.1:55341')
        throw new Error('Expected local auth link')
      const redirect = await fetch(url, { redirect: 'manual' })
      const callback = new URL(redirect.headers.get('location')!)
      if (
        callback.origin !== 'http://localhost:34681' ||
        !callback.searchParams.has('code')
      )
        throw new Error('Expected local PKCE callback')
      return callback.pathname + callback.search
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error('Local sign-in email did not arrive')
}
