// The photo picked on the add screen, handed to the analysis screen. A file does not fit
// into a link, and it must not outlive the visit.

let pending: File | null = null

export function setPendingPhoto(file: File): void {
  pending = file
}

export function takePendingPhoto(): File | null {
  const f = pending
  pending = null
  return f
}
