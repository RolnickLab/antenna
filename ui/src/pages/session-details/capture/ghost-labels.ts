/** A label's footprint over the capture, in pixels of the overlay. */
export interface Rect {
  height: number
  left: number
  top: number
  width: number
}

// Estimates of the .ghostGap pill: 10px tabular figures, 4px padding a side, 3px below its box.
const CHAR_WIDTH = 6
const PADDING = 8
const HEIGHT = 15
const OFFSET = 3

/** Where a label centred under a box, given in percent of the overlay, lands in pixels. */
export const getLabelRect = (
  box: { height: number; width: number; x: number; y: number },
  text: string,
  size: { height: number; width: number }
): Rect => {
  const width = text.length * CHAR_WIDTH + PADDING

  return {
    height: HEIGHT,
    left: ((box.x + box.width / 2) / 100) * size.width - width / 2,
    top: ((box.y + box.height) / 100) * size.height + OFFSET,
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
