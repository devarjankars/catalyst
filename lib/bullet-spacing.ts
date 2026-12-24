export const DEFAULT_MARKER_GAP = 5

export function markerGap(value?: string): number {
  const gap = Number.parseFloat(value ?? "")
  return Number.isFinite(gap) ? Math.max(0, gap) : DEFAULT_MARKER_GAP
}
