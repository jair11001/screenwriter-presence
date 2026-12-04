import { openDB } from 'idb'

const dbPromise = openDB('screenwriter-presence', 1, {
  upgrade(db) {
    if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts')
  },
})

export type DraftRecord<T> = { value:T; savedAt:string }
export async function saveDraft<T>(key:string,value:T) {
  const db=await dbPromise
  await db.put('drafts',{value,savedAt:new Date().toISOString()},key)
}
export async function readDraftRecord<T>(key:string):Promise<DraftRecord<T>|null>{
  const db=await dbPromise
  return (await db.get('drafts',key))??null
}
export async function readDraft<T>(key:string):Promise<T|null>{
  const record=await readDraftRecord<T>(key)
  return record?.value??null
}

export async function deleteDraft(key:string){
  const db=await dbPromise
  await db.delete('drafts',key)
}
