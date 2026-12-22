// Both code entry and the email callback must return to the same local URL.
export function returnPath(value: string | null | undefined, fallback = '/history') {
  if (!value?.startsWith('/') || /[\r\n\t\\]/.test(value)) return fallback
  try {
    const base = 'https://return.invalid'
    const target = new URL(value, base)
    if (target.origin === base && !target.pathname.startsWith('//')) {
      return target.pathname + target.search + target.hash
    }
  } catch {
    // Ignore malformed return URLs.
  }
  return fallback
}
