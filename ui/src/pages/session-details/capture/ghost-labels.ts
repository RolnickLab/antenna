/** A label's footprint over the capture, in pixels of the overlay. */
export interface Rect {
  height: number
  left: number
  top: number
  width: number
}

// Estimates of the .ghostGap pill: 10px tabular figures and 4px padding a side.
const CHAR_WIDTH = 6
const PADDING = 8
const HEIGHT = 15

/** On-screen gap between a box and the label under it. */
export const LABEL_GAP = 3

/**
 * How far the selected box's rings reach outside the box, on screen. It matches the
 * outermost hard ring of `.detection.active` in capture.module.scss (the 7px dark ring).
 * A label under the selected box starts below it, or the ring covers the label.
 */
export const SELECTED_RING_OUTSET = 7

/**
 * Where a label centred under a box, given in percent of the overlay, lands in pixels.
 *
 * Labels keep one on-screen size at every zoom, so their footprint in the overlay's own
 * (unzoomed) pixels shrinks as the zoom grows. `zoom` is the capture's zoom factor.
 */
export const getLabelRect = (
  box: { height: number; width: number; x: number; y: number },
  text: string,
  size: { height: number; width: number },
  zoom = 1,
  /** On-screen distance from the box's bottom edge to the label. */
  offset = LABEL_GAP
): Rect => {
  const width = (text.length * CHAR_WIDTH + PADDING) / zoom

  return {
    height: HEIGHT / zoom,
    left: ((box.x + box.width / 2) / 100) * size.width - width / 2,
    top: ((box.y + box.height) / 100) * size.height + offset / zoom,
    width,
  }
}

const intersects = (a: Rect, b: Rect) =>
  a.left < b.left + b.width &&
  b.left < a.left + a.width &&
  a.top < b.top + b.height &&
  b.top < a.top + a.height

/** The labels that clear every label kept before them, taking candidates nearest first. */
export const placeLabels = (
  candidates: { id: string; rect: Rect }[],
  blocked: Rect[] = []
) => {
  const placed = [...blocked]
  const shown = new Set<string>()

  candidates.forEach(({ id, rect }) => {
    if (!placed.some((other) => intersects(other, rect))) {
      placed.push(rect)
      shown.add(id)
    }
  })

  return shown
}
