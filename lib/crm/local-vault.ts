// §178 bóveda LOCAL en el teléfono (Miguel 2026-12-11 12:22 EST:
// «prefiero local, en el teléfono: botón Guardar, se guarda en
// lugar seguro y de ahí lo coge»). IndexedDB + WebCrypto AES-GCM
// con clave NO extraíble generada en el aparato: el documento
// delicado no sube a Supabase sin su sí explícito. Límites
// honestos PWA: iOS puede purgar IndexedDB si la app no se usa /
// falta espacio (instalar en pantalla de inicio reduce el riesgo),
// no hay biometría WebAuthn garantizada en PWA — abrir exige la
// sesión de Copiloto en ese teléfono; respaldo = export cifrado
// con clave que Miguel guarda. IRS WISP: cifrado en reposo,
// acceso solo dueño, auditoría local, retención bajo su control.
const DB = "copiloto-vault-v1"
export type VaultItem = { id: string; name: string; mime: string; clientName: string; savedAt: string; size: number }

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => { req.result.createObjectStore("kv"); req.result.createObjectStore("items", { keyPath: "id" }) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
const tx = <T>(db: IDBDatabase, store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => { const r = fn(db.transaction(store, mode).objectStore(store)); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })

async function vaultKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await tx<CryptoKey | undefined>(db, "kv", "readonly", (s) => s.get("key") as IDBRequest<CryptoKey | undefined>)
  if (existing) return existing
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])
  await tx(db, "kv", "readwrite", (s) => s.put(key, "key"))
  return key
}

export async function saveToLocalVault(blob: Blob, name: string, clientName: string): Promise<VaultItem> {
  const db = await openDb(); const key = await vaultKey(db)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, await blob.arrayBuffer())
  const item: VaultItem & { iv: Uint8Array; cipher: ArrayBuffer } = {
    id: crypto.randomUUID(), name, mime: blob.type || "application/octet-stream",
    clientName, savedAt: new Date().toISOString(), size: blob.size, iv, cipher,
  }
  await tx(db, "items", "readwrite", (s) => s.put(item))
  const { iv: _i, cipher: _c, ...meta } = item
  return meta
}
export async function listLocalVault(): Promise<VaultItem[]> {
  const db = await openDb()
  const all = await tx<any[]>(db, "items", "readonly", (s) => s.getAll() as IDBRequest<any[]>)
  return all.map(({ iv, cipher, ...m }) => m).sort((a, b) => b.savedAt.localeCompare(a.savedAt))
}
export async function openLocalVaultItem(id: string): Promise<Blob | null> {
  const db = await openDb(); const key = await vaultKey(db)
  const item = await tx<any>(db, "items", "readonly", (s) => s.get(id) as IDBRequest<any>)
  if (!item) return null
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: item.iv }, key, item.cipher)
  return new Blob([plain], { type: item.mime })
}
export async function deleteLocalVaultItem(id: string): Promise<void> {
  const db = await openDb(); await tx(db, "items", "readwrite", (s) => s.delete(id))
}
