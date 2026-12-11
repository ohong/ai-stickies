export function styleReturnPath(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/create/styles?')) return
  const params = new URLSearchParams(value.slice('/create/styles?'.length))
  const generationId = params.get('generationId')
  if (!generationId) return
  const selection = params.get('selected')
  const query = new URLSearchParams({ generationId })
  if (selection) query.set('selected', selection)
  return '/create/styles?' + query
}
