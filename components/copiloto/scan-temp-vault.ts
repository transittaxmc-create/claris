/**
 * Private, temporary on-device copies of iPhone scan-inbox captures.
 * Stored in this browser's IndexedDB (not uploaded or synced). The owner
 * can clear the temporary folder from More whenever it is no longer needed.
 */
const DB_NAME = "claris-temporary-captures"
const STORE_NAME = "captures"
const MAX_LOCAL_COPIES = 20

type TemporaryCapture = {
  id: string
  file: Blob
  name: string
  mimeType: string
  savedAt: string
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Local temporary storage is unavailable in this browser."))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error("Could not open temporary storage."))
  })
}

export async function saveTemporaryScan(file: File): Promise<number> {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite")
      const store = tx.objectStore(STORE_NAME)
      store.put({
        id: crypto.randomUUID(),
        file,
        name: file.name || "income-capture",
        mimeType: file.type || "image/jpeg",
        savedAt: new Date().toISOString(),
      } satisfies TemporaryCapture)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error || new Error("Could not save temporary capture."))
      tx.onabort = () => reject(tx.error || new Error("Temporary capture save was interrupted."))
    })
    const count = await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly")
      const request = tx.objectStore(STORE_NAME).count()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    if (count > MAX_LOCAL_COPIES) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite")
        const store = tx.objectStore(STORE_NAME)
        const request = store.getAll()
        request.onsuccess = () => {
          const oldest = (request.result as TemporaryCapture[])
            .sort((a, b) => a.savedAt.localeCompare(b.savedAt))
            .slice(0, count - MAX_LOCAL_COPIES)
          oldest.forEach((item) => store.delete(item.id))
        }
        request.onerror = () => reject(request.error)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
      return MAX_LOCAL_COPIES
    }
    return count
  } finally {
    db.close()
  }
}

export async function countTemporaryScans(): Promise<number> {
  const db = await openDatabase()
  try {
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly")
      const request = tx.objectStore(STORE_NAME).count()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error || new Error("Could not count temporary captures."))
    })
  } finally {
    db.close()
  }
}

export async function clearTemporaryScans(): Promise<void> {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite")
      tx.objectStore(STORE_NAME).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error || new Error("Could not clear temporary captures."))
      tx.onabort = () => reject(tx.error || new Error("Temporary folder clear was interrupted."))
    })
  } finally {
    db.close()
  }
}
