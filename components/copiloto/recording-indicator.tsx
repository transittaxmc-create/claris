/**
 * Recording indicator — camera icon + flashing blue LED.
 * No text, no bar. Just the discreet recording notice.
 */
export function RecordingIndicator() {
  return (
    <div
      className="pointer-events-none fixed top-3 right-3 z-50 flex items-center gap-1.5"
      aria-label="Recording in progress"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        className="size-4 text-neutral-300"
      >
        <path d="M6.75 2.988a3 3 0 0 1 1.5 2.597v1.097a3 3 0 0 0 3 3h.993A3 3 0 0 0 15 7.085v-1.097a3 3 0 0 1 1.5-2.597" strokeWidth="1.5" strokeLinejoin="round" strokeLinejoin="round" />
        <path d="M9.75 8.25H6a2.25 2.25 0 0 0-2.25 2.25v8.25A2.25 2.25 0 0 0 6 19.5h12a2.25 2.25 0 0 0 2.25-2.25v-8.25a2.25 2.25 0 0 0-2.25-2.25H15" strokeWidth="1.5" strokeLinejoin="round" strokeLinejoin="round" />
      </svg>
      <span className="relative flex size-2.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75" />
        <span className="relative inline-flex size-2.5 rounded-full bg-blue-500 shadow-[0_0_10px_#3b82f6]" />
      </span>
    </div>
  )
}
