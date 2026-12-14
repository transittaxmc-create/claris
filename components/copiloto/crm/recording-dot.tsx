/**
 * Replaced 2026-12-03 (Miguel's order): this file used to be a FAKE
 * recording dot. No fake recording light may exist in the app.
 * §259 (Miguel, 2026-12-14): the camera switch no longer floats at
 * the top right — it lives in MORE, next to the Photo button switch.
 * Anything importing this gets that same real switch.
 */
import { CameraRecordingSwitch } from "../recording-indicator"

export default function RecordingDot() {
  return <CameraRecordingSwitch />
}
