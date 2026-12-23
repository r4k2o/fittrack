// The scanner's camera. iOS asks for the camera again on nearly every request a Home
// Screen app makes, so one stream is kept between scans: it pauses when the scanner
// closes and is let go after a few minutes. After a restart of the app iOS asks once
// more; a web app cannot change that.

const KEEP_MS = 5 * 60_000

let held: MediaStream | null = null
let timer: number | undefined

const trackOf = (s: MediaStream | null) => s?.getVideoTracks()[0]

export function closeScanCamera(): void {
  window.clearTimeout(timer)
  held?.getTracks().forEach((t) => t.stop())
  held = null
}

export async function openScanCamera(): Promise<MediaStream> {
  window.clearTimeout(timer)
  const track = trackOf(held)
  // after a call or a trip to another app the track can be dead or silent: start over
  if (held && track?.readyState === 'live' && !track.muted) {
    track.enabled = true
    return held
  }
  closeScanCamera()
  held = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  })
  return held
}

/** Stops filming but keeps the permission for the next scan. */
export function pauseScanCamera(): void {
  const track = trackOf(held)
  if (!track) return
  if ((track.getSettings() as MediaTrackSettings & { torch?: boolean }).torch) void track.applyConstraints({ advanced: [{ torch: false } as MediaTrackConstraintSet] }).catch(() => undefined)
  track.enabled = false
  window.clearTimeout(timer)
  timer = window.setTimeout(closeScanCamera, KEEP_MS)
}
