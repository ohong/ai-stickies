import type { Design } from './paint'

export interface Keepsake {
  name: string
  file: Blob
  design?: Design
  subject?: Blob
}

export interface SavedSticker extends Omit<Keepsake, 'subject'> {
  id: string
  saved: number
  favorite: boolean
  folder: string
  cutoutId?: string
}

type RecordData = Omit<SavedSticker, 'file'> & { file: ArrayBuffer }

function album<T>(mode: IDBTransactionMode, run: (stickers: IDBObjectStore, cutouts: IDBObjectStore) => T) {
  return new Promise<T>((resolve, reject) => {
    const request = indexedDB.open('ai-stickies', 1)
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('stickers', { keyPath: 'id' }).createIndex('cutout', 'cutoutId')
      db.createObjectStore('cutouts')
    }
    request.onblocked = () => reject(new Error('Close other tabs and try again'))
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const tx = db.transaction(['stickers', 'cutouts'], mode)
      try {
        tx.onabort = () => reject(tx.error)
        const result = run(tx.objectStore('stickers'), tx.objectStore('cutouts'))
        tx.oncomplete = () => resolve(result)
      } catch (error) {
        tx.abort()
        reject(error)
      } finally {
        db.close()
      }
    }
  })
}

// Private WebKit sessions reject Blob values in IndexedDB. Read bytes before the transaction opens.
export async function collect(items: Keepsake[], folder = '') {
  const saved = Date.now()
  const cutouts = new Map<Blob, { id: string; bytes: ArrayBuffer }>()
  const rows: RecordData[] = []
  for (const { name, file, design, subject } of items) {
    if (subject && !cutouts.has(subject)) {
      cutouts.set(subject, { id: crypto.randomUUID(), bytes: await subject.arrayBuffer() })
    }
    rows.push({
      id: crypto.randomUUID(),
      name,
      design,
      file: await file.arrayBuffer(),
      saved: saved - rows.length,
      cutoutId: subject ? cutouts.get(subject)!.id : undefined,
      folder,
      favorite: false,
    })
  }
  await album('readwrite', (store, images) => {
    for (const { id, bytes } of cutouts.values()) images.add(bytes, id)
    for (const item of rows) store.add(item)
  })
}

function sticker(row: RecordData): SavedSticker {
  return { ...row, file: new Blob([row.file], { type: 'image/png' }) }
}

export async function getAlbum(): Promise<SavedSticker[]> {
  const all = await album('readonly', store => store.getAll())
  return all.result.map(sticker).sort((a, b) => b.saved - a.saved)
}

export async function getSticker(id: string): Promise<SavedSticker | undefined> {
  const single = await album('readonly', store => store.get(id))
  return single.result && sticker(single.result)
}

export async function getCutout(id: string) {
  const request = await album('readonly', (_, images) => images.get(id))
  if (!request.result) throw new Error('Missing cutout')
  return new Blob([request.result], { type: 'image/png' })
}

export function changeStickers(
  ids: string[],
  changes: Partial<Pick<SavedSticker, 'favorite' | 'folder' | 'name'>> | 'delete'
) {
  return album('readwrite', (store, images) => {
    for (const id of ids) {
      const request = store.get(id)
      request.onsuccess = () => {
        const row: RecordData = request.result
        if (!row) return
        if (changes !== 'delete') {
          store.put({ ...row, ...changes })
          return
        }
        store.delete(id)
        const key = row.cutoutId
        if (key) {
          const references = store.index('cutout').count(key)
          references.onsuccess = () => {
            if (!references.result) images.delete(key)
          }
        }
      }
    }
  })
}
