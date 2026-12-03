import { openDB } from 'idb'

const dbPromise = openDB('screenwriter-presence', 1, {
  upgrade(db) {
    if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts')
  },
})

export async function saveDraft(key: string, value: unknown) {
  const db = await dbPromise
  await db.put('drafts', { value, savedAt: new Date().toISOString() }, key)
}

export async function readDraft<T>(key: string): Promise<T | null> {
  const db = await dbPromise
  const record = await db.get('drafts', key)
  return record?.value ?? null
}
