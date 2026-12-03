/** Tiny camera + flashing blue LED. No text, no bar — just the icon. */
export default function RecordingDot() {
  return (
    <div
      aria-label="Recording"
      style={{
        position: "fixed",
        top: 10,
        right: 10,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: 28,
        height: 28,
        pointerEvents: "none",
      }}
    >
      <svg
        viewBox="0 0 24 24"
        width="22"
        height="22"
        aria-hidden="true"
        style={{ color: "#9aa8bc"}}
      >
        <path
          d="M6.75 2.988a3 3 0 0 1 1.5 2.597v1.097a3 3 0 0 0 3 3h.993A3 3 0 0 0 15 7.085v-1.097a3 3 0 0 1 1.5-2.597"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M9.75 8.25H6a2.25 2.25 0 0 0-2.25 2.25v8.25A2.25 2.25 0 0 0 6 19.5h12a2.25 2.25 0 0 0 2.25-2.25v-8.25a2.25 2.25 0 0 0-2.25-2.25H15"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
      <span
        style={{
          position: "absolute",
          top: 2,
          right: 2,
          width: 8,
          height: 8,
          borderRadius: "50%",
          background: "#3b82f6",
          boxShadow: "0 0 8px 2px #3b82f6",
          animation: "recBlink 1s steps(2, start) infinite",
        }
      />
      <style>{`@keyframes recBlink { 0%, 100% { opacity: 1; } 50% { opacity: 0.15; } }`}</style>
    </div>
  )
}
