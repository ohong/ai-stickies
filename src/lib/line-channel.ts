export function lineChannel() {
  const id = process.env.LINE_BOT_ID?.trim()
  const secret = process.env.LINE_CHANNEL_SECRET?.trim()
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim()
  if (!process.env.CRON_SECRET?.trim() || !id || !/^@[A-Za-z0-9_.-]{2,40}$/.test(id) || !secret || !token)
    return null
  return { id, secret, token }
}
