"use client"

/**
 * REAL camera recording — camera icon + flashing blue light (Miguel's
 * order, 2026-12-03, accepted on the call as the REAL version).
 *
 * The icon and the light are shown ONLY while a MediaRecorder is truly
 * in the "recording" state, fed by the phone's own camera
 * (navigator.mediaDevices.getUserMedia). If permission is denied, there
 * is no camera, the context is not secure, or the recording stops or
 * fails for any reason, NOTHING is shown — this component never claims
 * to record when it is not recording. (It replaces the old fake
 * icon-only indicator, which recorded nothing.)
 *
 * Storage is ON THIS PHONE ONLY: video segments (10 seconds each) go to
 * the browser's IndexedDB and are never uploaded anywhere. Rolling cap
 * of ~300 MB — the oldest segments delete themselves. Tapping the icon
 * opens the list of saved segments: play, delete one, delete all, or
 * stop the recording.
 *
 * One shared recorder core serves every screen that mounts this
 * component (TODAY, Trip Detail, Day summary): a single camera stream.
 *
 * §222 (Miguel, 2026-12-12 00:26 EST, from his iPhone): the camera
 * NEVER asks permission when the app opens. It is OFF by default and
 * only starts when Miguel taps its visible switch ON — the system
 * permission prompt, if needed, appears only on that tap. Turning it
 * OFF persists on this phone (localStorage) and reopening the app
 * never turns it on by itself.
 *
 * VISIBILITY (Miguel's order, 2026-12-03 ~15:11 EST): the indicator
 * renders through a portal to document.body with the maximum
 * z-index, so NO app layer — sheet, backdrop, header, the top band
 * he calls the "skin" — can ever cover it: while it records, the
 * camera and its blue light sit on top of everything, visible.
 */
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

/* ------------------------------------------------------------------ */
/* On-device storage (IndexedDB) — nothing ever leaves the phone       */
/* ------------------------------------------------------------------ */

const DB_NAME = "copiloto-recordings"
const STORE = "segments"
const MAX_BYTES = 300 * 1024 * 1024 // rolling cap: oldest segments auto-delete
const SEGMENT_MS = 10_000
const RECORDER_BPS = 1_200_000

type SegMeta = { id: number; ts: number; size: number; mime: string }

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id", autoIncrement: true })
        store.createIndex("ts", "ts", { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function txDone(db: IDBDatabase, mode: IDBTransactionMode, run: (store: IDBObjectStore) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode)
    run(t.objectStore(STORE))
    t.oncomplete = () => resolve()
    t.onerror = () => reject(t.error)
    t.onabort = () => reject(t.error)
  })
}

async function idbAddSegment(blob: Blob, mime: string): Promise<void> {
  try {
    const db = await openDb()
    await txDone(db, "readwrite", (store) => {
      store.add({ ts: Date.now(), size: blob.size, mime, blob })
    })
    db.close()
    await idbPrune()
  } catch {
    /* storage full or unavailable: recording continues, this segment is lost */
  }
}

async function idbListSegments(): Promise<SegMeta[]> {
  try {
    const db = await openDb()
    const metas = await new Promise<SegMeta[]>((resolve, reject) => {
      const out: SegMeta[] = []
      const t = db.transaction(STORE, "readonly")
      const cursorReq = t.objectStore(STORE).index("ts").openCursor(null, "prev")
      cursorReq.onsuccess = () => {
        const cur = cursorReq.result
        if (cur) {
          const v = cur.value as { ts: number; size: number; mime: string }
          out.push({ id: cur.primaryKey as number, ts: v.ts, size: v.size, mime: v.mime })
          cur.continue()
        } else resolve(out)
      }
      cursorReq.onerror = () => reject(cursorReq.error)
    })
    db.close()
    return metas
  } catch {
    return []
  }
}

async function idbGetBlob(id: number): Promise<Blob | null> {
  try {
    const db = await openDb()
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(id)
      req.onsuccess = () => {
        const v = req.result as { blob?: Blob } | undefined
        resolve(v?.blob ?? null)
      }
      req.onerror = () => reject(req.error)
    })
    db.close()
    return blob
  } catch {
    return null
  }
}

async function idbDeleteSegment(id: number): Promise<void> {
  try {
    const db = await openDb()
    await txDone(db, "readwrite", (store) => store.delete(id))
    db.close()
  } catch { /* noop */ }
}

async function idbClearAll(): Promise<void> {
  try {
    const db = await openDb()
    await txDone(db, "readwrite", (store) => store.clear())
    db.close()
  } catch { /* noop */ }
}

async function idbPrune(): Promise<void> {
  try {
    const db = await openDb()
    const entries = await new Promise<{ id: number; size: number }[]>((resolve, reject) => {
      const out: { id: number; size: number }[] = []
      const t = db.transaction(STORE, "readonly")
      const cursorReq = t.objectStore(STORE).index("ts").openCursor() // oldest first
      cursorReq.onsuccess = () => {
        const cur = cursorReq.result
        if (cur) {
          const v = cur.value as { size: number }
          out.push({ id: cur.primaryKey as number, size: v.size || 0 })
          cur.continue()
        } else resolve(out)
      }
      cursorReq.onerror = () => reject(cursorReq.error)
    })
    let total = entries.reduce((s, e) => s + e.size, 0)
    if (total > MAX_BYTES) {
      const doomed: number[] = []
      for (const e of entries) {
        if (total <= MAX_BYTES) break
        doomed.push(e.id)
        total -= e.size
      }
      if (doomed.length) {
        await txDone(db, "readwrite", (store) => doomed.forEach((id) => store.delete(id)))
      }
    }
    db.close()
  } catch { /* noop */ }
}

/* ------------------------------------------------------------------ */
/* Shared recorder core — one camera stream for every mounted screen   */
/* ------------------------------------------------------------------ */

type RecState = "idle" | "starting" | "recording" | "denied" | "unavailable" | "stopped" | "error"

const ENABLED_KEY = "copiloto_camera_enabled_v1"

function persistEnabled(on: boolean) {
  try { window.localStorage.setItem(ENABLED_KEY, on ? "1" : "0") } catch { /* private mode */ }
}

const core = {
  state: "idle" as RecState,
  // §222: OFF unless Miguel taps the switch in THIS session. The
  // persisted flag records his last choice; it is never used to
  // auto-start the camera or ask permission on open/reopen.
  enabled: false,
  mounts: 0,
  unmountTimer: null as ReturnType<typeof setTimeout> | null,
  stream: null as MediaStream | null,
  recorder: null as MediaRecorder | null,
  mime: "",
  listeners: new Set<() => void>(),
  emit() {
    core.listeners.forEach((f) => f())
  },
  setState(s: RecState) {
    if (core.state !== s) {
      core.state = s
      core.emit()
    }
  },
}

function pickMime(): string {
  const candidates = ["video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", ""]
  for (const c of candidates) {
    if (c === "") return ""
    try {
      if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c)) return c
    } catch { /* keep looking */ }
  }
  return ""
}

function stopTracks() {
  if (core.stream) {
    core.stream.getTracks().forEach((t) => {
      try { t.stop() } catch { /* noop */ }
    })
    core.stream = null
  }
}

function teardown(endState: RecState) {
  const rec = core.recorder
  core.recorder = null
  if (rec) {
    rec.ondataavailable = null
    rec.onstop = null
    rec.onerror = null
    if (rec.state !== "inactive") {
      try { rec.stop() } catch { /* noop */ }
    }
  }
  stopTracks()
  core.setState(endState)
}

function setEnabled(on: boolean) {
  core.enabled = on
  persistEnabled(on)
  core.emit()
}

async function acquire() {
  // §222: only ever called from Miguel's tap on the switch.
  if (!core.enabled) return
  if (core.state === "recording" || core.state === "starting") return
  if (typeof window === "undefined" || !window.isSecureContext || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    setEnabled(false)
    core.setState("unavailable")
    return
  }
  core.setState("starting")
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: true })
  } catch {
    setEnabled(false)
    core.setState("denied")
    return
  }
  if (!core.enabled) {
    // Miguel turned it off while the permission prompt was up: release.
    stream.getTracks().forEach((t) => t.stop())
    core.setState("idle")
    return
  }
  core.stream = stream
  const mime = pickMime()
  core.mime = mime
  let rec: MediaRecorder
  try {
    rec = mime ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: RECORDER_BPS }) : new MediaRecorder(stream, { videoBitsPerSecond: RECORDER_BPS })
  } catch {
    stopTracks()
    setEnabled(false)
    core.setState("error")
    return
  }
  core.recorder = rec
  rec.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) void idbAddSegment(ev.data, core.mime || ev.data.type || "video/webm")
  }
  rec.onstop = () => {
    if (core.recorder === rec) {
      core.recorder = null
      stopTracks()
      if (core.state === "recording") { setEnabled(false); core.setState("stopped") }
    }
  }
  rec.onerror = () => {
    if (core.recorder === rec) { setEnabled(false); teardown("error") }
  }
  stream.getVideoTracks().forEach((track) => {
    track.onended = () => {
      // The camera itself went away (app backgrounded, device busy…):
      // the light must go off — never claim a recording that is not live.
      if (core.recorder === rec) { setEnabled(false); teardown("stopped") }
    }
  })
  try {
    rec.start(SEGMENT_MS)
  } catch {
    setEnabled(false)
    teardown("error")
    return
  }
  if (rec.state === "recording") core.setState("recording")
  else { setEnabled(false); teardown("error") }
}

function mountCore() {
  core.mounts += 1
  if (core.unmountTimer) {
    clearTimeout(core.unmountTimer)
    core.unmountTimer = null
  }
  // §222: mounting a screen NEVER starts the camera and NEVER asks
  // permission. Only Miguel's tap on the switch does.
}

function unmountCore() {
  core.mounts = Math.max(0, core.mounts - 1)
  if (core.mounts === 0 && !core.unmountTimer) {
    // Short grace so moving TODAY -> Trip Detail keeps one recording
    // without a new permission prompt; if no screen comes back, stop
    // for real, release the camera and stay OFF.
    core.unmountTimer = setTimeout(() => {
      core.unmountTimer = null
      if (core.mounts > 0) return
      setEnabled(false)
      const rec = core.recorder
      core.recorder = null
      if (rec && rec.state !== "inactive") {
        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) void idbAddSegment(ev.data, core.mime || ev.data.type || "video/webm")
        }
        rec.onstop = () => stopTracks()
        try { rec.stop() } catch { stopTracks() }
      } else {
        stopTracks()
      }
      core.setState("idle")
    }, 2500)
  }
}

function turnOn() {
  setEnabled(true)
  void acquire()
}

function turnOff() {
  setEnabled(false)
  stopRecordingNow()
}

function stopRecordingNow() {
  const rec = core.recorder
  if (rec && rec.state !== "inactive") {
    try { rec.stop() } catch { teardown("stopped") }
  } else {
    teardown("stopped")
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    // §222: coming back to the foreground NEVER restarts the camera
    // and NEVER asks permission. If the system killed it, it stays
    // OFF until Miguel taps the switch again.
    if (document.visibilityState === "hidden" && core.recorder && core.recorder.state !== "recording") {
      setEnabled(false)
      core.setState("stopped")
    }
  })
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

function fmtSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}

function fmtWhen(ts: number): string {
  const d = new Date(ts)
  return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`
}

export function RecordingIndicator() {
  const [state, setState] = useState<RecState>(core.state)
  const [enabled, setEnabledState] = useState(core.enabled)
  const [open, setOpen] = useState(false)
  const [segs, setSegs] = useState<SegMeta[]>([])
  const [playUrl, setPlayUrl] = useState<string | null>(null)
  const playIdRef = useRef<number | null>(null)

  useEffect(() => {
    const fn = () => { setState(core.state); setEnabledState(core.enabled) }
    core.listeners.add(fn)
    fn()
    mountCore()
    return () => {
      core.listeners.delete(fn)
      unmountCore()
    }
  }, [])

  useEffect(() => {
    if (state !== "recording") {
      if (playUrl) {
        URL.revokeObjectURL(playUrl)
        setPlayUrl(null)
        playIdRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  const recording = state === "recording"
  const starting = state === "starting"

  const refreshList = () => {
    void idbListSegments().then(setSegs)
  }

  const togglePanel = () => {
    if (!open) refreshList()
    else if (playUrl) {
      URL.revokeObjectURL(playUrl)
      setPlayUrl(null)
      playIdRef.current = null
    }
    setOpen(!open)
  }

  const play = async (id: number) => {
    if (playIdRef.current === id && playUrl) {
      URL.revokeObjectURL(playUrl)
      setPlayUrl(null)
      playIdRef.current = null
      return
    }
    const blob = await idbGetBlob(id)
    if (!blob) return
    if (playUrl) URL.revokeObjectURL(playUrl)
    playIdRef.current = id
    setPlayUrl(URL.createObjectURL(blob))
  }

  const total = segs.reduce((s, x) => s + x.size, 0)

  return createPortal(
    <>
      <div
        style={{
          position: "fixed",
          top: "calc(env(safe-area-inset-top, 0px) + 10px)",
          right: 10,
          zIndex: 2147483000,
          display: "flex",
          alignItems: "center",
          gap: 6,
          height: 32,
          padding: "0 6px 0 8px",
          borderRadius: 999,
          border: "1px solid rgba(255,255,255,0.18)",
          background: "rgba(10,14,22,0.55)",
          backdropFilter: "blur(4px)",
        }}
      >
        <button
          type="button"
          aria-label={recording ? "Recording in progress — tap to manage recordings" : "Camera off — tap to manage recordings"}
          onClick={togglePanel}
          style={{ display: "flex", alignItems: "center", gap: 5, background: "none", border: "none", padding: 2, cursor: "pointer" }}
        >
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" style={{ color: recording ? "#c7d2e0" : "#7d8aa0", flex: "none" }}>
            <path d="M6.75 2.988a3 3 0 0 1 1.5 2.597v1.097a3 3 0 0 0 3 3h.993A3 3 0 0 0 15 7.085v-1.097a3 3 0 0 1 1.5-2.597" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M9.75 8.25H6a2.25 2.25 0 0 0-2.25 2.25v8.25A2.25 2.25 0 0 0 6 19.5h12a2.25 2.25 0 0 0 2.25-2.25v-8.25a2.25 2.25 0 0 0-2.25-2.25H15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          </svg>
          {recording && (
            <span
              aria-hidden="true"
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: "#3b82f6",
                boxShadow: "0 0 8px 2px #3b82f6",
                animation: "recBlinkReal 1s steps(2, start) infinite",
                flex: "none",
              }}
            />
          )}
          <style>{`@keyframes recBlinkReal { 0%, 100% { opacity: 1; } 50% { opacity: 0.15; } }`}</style>
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label={enabled ? "Turn camera off" : "Turn camera on"}
          onClick={() => (enabled ? turnOff() : turnOn())}
          style={{
            width: 40,
            height: 22,
            borderRadius: 999,
            border: "1px solid rgba(255,255,255,0.25)",
            background: enabled ? "#2563eb" : "rgba(255,255,255,0.14)",
            position: "relative",
            cursor: "pointer",
            flex: "none",
            padding: 0,
          }}
        >
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              top: 2,
              left: enabled ? 20 : 2,
              width: 16,
              height: 16,
              borderRadius: "50%",
              background: "#fff",
              transition: "left 0.15s ease",
            }}
          />
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Recordings saved on this phone"
          style={{
            position: "fixed",
            top: "calc(env(safe-area-inset-top, 0px) + 50px)",
            right: 10,
            zIndex: 2147483000,
            width: 300,
            maxWidth: "calc(100vw - 20px)",
            maxHeight: "62vh",
            overflowY: "auto",
            borderRadius: 14,
            border: "1px solid rgba(255,255,255,0.16)",
            background: "rgba(13,18,28,0.97)",
            color: "#e7edf5",
            padding: 12,
            boxShadow: "0 12px 32px rgba(0,0,0,0.5)",
            font: "13px/1.4 system-ui, sans-serif",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <strong style={{ fontSize: 13 }}>Recordings on this phone</strong>
            <button type="button" onClick={togglePanel} aria-label="Close" style={{ background: "none", border: "none", color: "#9aa8bc", fontSize: 16, cursor: "pointer", padding: 2 }}>✕</button>
          </div>
          <p style={{ margin: "6px 0 10px", color: "#9aa8bc", fontSize: 12 }}>
            Saved only on this phone — nothing is uploaded. The oldest delete themselves past ~300 MB.
          </p>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: "8px 10px", marginBottom: 10 }}>
            <span style={{ fontSize: 12.5 }}>
              <strong style={{ display: "block", fontSize: 12.5 }}>Camera {enabled ? "ON" : "OFF"}</strong>
              <span style={{ color: "#9aa8bc", fontSize: 11.5 }}>Off by default. It starts only when you turn it on — permission is asked only then, never when the app opens.</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-label={enabled ? "Turn camera off" : "Turn camera on"}
              onClick={() => (enabled ? turnOff() : turnOn())}
              style={{ width: 46, height: 26, borderRadius: 999, border: "1px solid rgba(255,255,255,0.25)", background: enabled ? "#2563eb" : "rgba(255,255,255,0.14)", position: "relative", cursor: "pointer", flex: "none", padding: 0 }}
            >
              <span aria-hidden="true" style={{ position: "absolute", top: 2, left: enabled ? 24 : 2, width: 20, height: 20, borderRadius: "50%", background: "#fff", transition: "left 0.15s ease" }} />
            </button>
          </div>

          {playUrl && (
            <video src={playUrl} controls autoPlay playsInline style={{ width: "100%", borderRadius: 10, marginBottom: 10, background: "#000" }} />
          )}

          {segs.length === 0 ? (
            <p style={{ color: "#9aa8bc", fontSize: 12, margin: "4px 0 10px" }}>No segments yet — the first one lands after 10 seconds of recording.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
              {segs.map((s) => (
                <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(255,255,255,0.05)", borderRadius: 9, padding: "6px 8px" }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 12 }}>{fmtWhen(s.ts)}</span>
                    <span style={{ display: "block", fontSize: 11, color: "#9aa8bc" }}>{fmtSize(s.size)}</span>
                  </span>
                  <button type="button" onClick={() => void play(s.id)} style={{ background: "rgba(59,130,246,0.18)", color: "#bcd6ff", border: "1px solid rgba(59,130,246,0.4)", borderRadius: 7, padding: "4px 9px", fontSize: 12, cursor: "pointer" }}>
                    {playIdRef.current === s.id && playUrl ? "Close" : "Play"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { void idbDeleteSegment(s.id).then(refreshList) }}
                    style={{ background: "rgba(220,60,60,0.14)", color: "#ffb4b4", border: "1px solid rgba(220,60,60,0.35)", borderRadius: 7, padding: "4px 9px", fontSize: 12, cursor: "pointer" }}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {recording && (
            <button
              type="button"
              onClick={() => { turnOff(); setOpen(false) }}
              style={{ flex: 1, background: "#b91c1c", color: "#fff", border: "none", borderRadius: 8, padding: "8px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
            >
              Turn camera off
            </button>
            )}
            {segs.length > 0 && (
              <button
                type="button"
                onClick={() => { void idbClearAll().then(refreshList) }}
                style={{ flex: 1, background: "rgba(255,255,255,0.08)", color: "#e7edf5", border: "1px solid rgba(255,255,255,0.18)", borderRadius: 8, padding: "8px 10px", fontSize: 12, cursor: "pointer" }}
              >
                Delete all ({fmtSize(total)})
              </button>
            )}
          </div>
        </div>
      )}
    </>,
    document.body,
  )
}
