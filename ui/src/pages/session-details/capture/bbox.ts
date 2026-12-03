export interface BoxStyle {
  width: string
  height: string
  top: string
  left: string
}

/** A box is four finite pixel coordinates; anything else has no geometry to draw. */
const isDrawable = (bbox?: number[] | null): bbox is number[] =>
  !!bbox && bbox.length === 4 && bbox.every(Number.isFinite)

/**
 * Place a detection box over its capture, as percentages. The dimensions must be
 * the stored ones for the box's own capture: a box from a neighbouring frame
 * scaled by the current capture's dimensions lands in the wrong place.
 */
export const bboxToPercentStyle = (
  bbox: number[] | null | undefined,
  width?: number | null,
  height?: number | null
): BoxStyle | undefined => {
  if (!isDrawable(bbox) || !width || !height) {
    return undefined
  }

  const [boxLeft, boxTop, boxRight, boxBottom] = bbox

  return {
    width: `${((boxRight - boxLeft) / width) * 100}%`,
    height: `${((boxBottom - boxTop) / height) * 100}%`,
    top: `${(boxTop / height) * 100}%`,
    left: `${(boxLeft / width) * 100}%`,
  }
}

/** Centre of a detection box in the same percentage space, for drawing a path. */
export const bboxToPercentCentre = (
  bbox: number[] | null | undefined,
  width?: number | null,
  height?: number | null
): { x: number; y: number } | undefined => {
  if (!isDrawable(bbox) || !width || !height) {
    return undefined
  }

  const [boxLeft, boxTop, boxRight, boxBottom] = bbox

  return {
    x: ((boxLeft + boxRight) / 2 / width) * 100,
    y: ((boxTop + boxBottom) / 2 / height) * 100,
  }
}
