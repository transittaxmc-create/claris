/**
 * Replaced 2026-12-03 (Miguel's order): this file used to be a FAKE
 * recording dot — a camera icon and a flashing light that recorded
 * nothing. No fake recording light may exist in the app, so anything
 * importing this now gets the REAL recording indicator, whose icon and
 * light appear only while the phone camera is truly recording.
 */
import { RecordingIndicator } from "../recording-indicator"

export default function RecordingDot() {
  return <RecordingIndicator />
}
