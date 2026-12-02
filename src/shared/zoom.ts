// Whole-app zoom (Ctrl+Plus / Ctrl+Minus / Ctrl+0, and Ctrl+mouse wheel).
// The same steps as a browser, so each press is a noticeable but not
// jarring change. Pure functions, shared by the main process (which
// applies and saves the zoom) and the renderer (which shows it).

export const ZOOM_STEPS = [0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]

export const DEFAULT_ZOOM = 1

// The next step up (1) or down (-1) from `current`, staying put at either
// end. A factor between two steps (e.g. from an older version, or a
// hand-edited config) moves to the nearest step in that direction.
export function stepZoom(current: number, direction: 1 | -1): number {
  if (direction === 1) {
    return ZOOM_STEPS.find((step) => step > current + 0.001) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]
  }
  return [...ZOOM_STEPS].reverse().find((step) => step < current - 0.001) ?? ZOOM_STEPS[0]
}

// A saved zoom factor, if it's a usable one - anything else (missing,
// not a number, absurdly small or large) falls back to 100%.
export function savedZoomOrDefault(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_ZOOM
  if (value < ZOOM_STEPS[0] || value > ZOOM_STEPS[ZOOM_STEPS.length - 1]) return DEFAULT_ZOOM
  return value
}

// "110%", for the indicator shown when the zoom isn't 100%.
export function zoomPercentLabel(factor: number): string {
  return `${Math.round(factor * 100)}%`
}
