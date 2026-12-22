export function configuredLiffId() {
  const id = process.env.NEXT_PUBLIC_LINE_LIFF_ID?.trim()
  return id && /^\d+-[A-Za-z0-9_-]+$/.test(id) ? id : null
}
export const liffId = configuredLiffId()
export const liffUrl = liffId ? 'https://liff.line.me/' + liffId : null

export interface LineImage {
  type: 'image'
  originalContentUrl: string
  previewImageUrl: string
}

export interface Picker {
  init(options: { liffId: string }): Promise<void>
  isLoggedIn(): boolean
  isInClient(): boolean
  isApiAvailable(name: 'shareTargetPicker'): boolean
  shareTargetPicker(messages: LineImage[]): Promise<{ status: 'success' } | undefined>
}
