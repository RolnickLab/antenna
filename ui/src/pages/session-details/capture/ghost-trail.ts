import { PathFrame } from 'data-services/models/occurrence-path'
import { CONSTANTS } from 'nova-ui-kit/constants'
import { bboxToPercentCentre, bboxToPercentStyle } from './bbox'

// Enough neighbouring frames to read the animal's movement, few enough that a long
// occurrence does not smear the capture. The path line runs through every frame
// regardless, since one thin line stays legible.
export const MAX_GHOST_BOXES = 16

// One colour for every path frame, whether it comes before or after the capture on
// screen. It is not the selection blue: that belongs to the box of the occurrence
// being viewed, and a path frame wearing it read as the live box rather than a past one.
// It is the same amber a low-scoring live box outlines itself in, which the dashes and
// the fade are what separate it from.
export const GHOST_COLOR = CONSTANTS.COLORS.warning[500]

// No path frame is drawn solid. Solid is how the capture on screen looks, and telling
// the two apart is the reason the others fade at all.
const MAX_GHOST_OPACITY = 0.75
// Far frames stay faint enough to read as context, dark enough to still be seen.
const MIN_GHOST_OPACITY = 0.2
const OPACITY_FALLOFF = 0.08

// Detections overlapping the one on screen at least this much are an insect at rest, and
// are drawn as one box with a count. Resting moths measured 0.9 or more.
export const REST_MIN_IOU = 0.6
// One overlapping neighbour is clearer as a ghost than as a badge.
const REST_MIN_DETECTIONS = 3

/** One frame of the path drawn over a capture it was not measured in. */
export interface Ghost {
  /** Frames between this one and the capture on screen; the neighbour is 1. */
  distance: number
  frame: PathFrame
  height: number
  id: string
  /** This frame was captured before the one on screen. */
  isEarlier: boolean
  /**
   * Seconds from the capture being viewed to this frame, negative for an earlier one.
   * Null when either timestamp is missing, which is the only honest answer then.
   */
  offsetSeconds: number | null
  opacity: number
  /** Where the frame sits along the whole track, counted from 1. */
  position: number
  width: number
  x: number
  y: number
  /** Nearer frames stack over further ones, the way onion skins do. */
  zIndex: number
}

/** Detections either side of the one on screen whose boxes sit on top of it. */
export interface Rest {
  /** Where the detection on screen sits in frames. */
  activeIndex: number
  /** The run in path order, the detection on screen included. */
  frames: PathFrame[]
  height: number
  width: number
  x: number
  y: number
}

export interface Trail {
  ghosts: Ghost[]
  points: string
  /** Absent unless neighbours are stacked on the detection on screen. */
  rest?: Rest
  /** Ghost boxes drawn, which the cap can hold below the path's length. */
  shownCount: number
  /** Frames in the whole path, which is more than the trail draws. */
  total: number
}

const frameBox = (frame: PathFrame) => {
  const style = bboxToPercentStyle(
    frame.bbox,
    frame.captureWidth,
    frame.captureHeight
  )

  return style
    ? {
        height: parseFloat(style.height),
        width: parseFloat(style.width),
        x: parseFloat(style.left),
        y: parseFloat(style.top),
      }
    : undefined
}

type Box = NonNullable<ReturnType<typeof frameBox>>

export const getIoU = (a: Box, b: Box) => {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  const overlap = Math.max(0, width) * Math.max(0, height)
  const union = a.width * a.height + b.width * b.height - overlap

  return union > 0 ? overlap / union : 0
}

/**
 * The first and last index of the unbroken run around the anchor whose boxes overlap the
 * anchor's own. Measuring against the anchor, not each neighbour, keeps a slow crawl visible.
 */
const findRest = (
  boxes: (Box | undefined)[],
  anchor: number,
  anchorBox: Box
) => {
  const overlaps = (index: number) => {
    const box = boxes[index]

    return !!box && getIoU(box, anchorBox) >= REST_MIN_IOU
  }
  let start = anchor
  let end = anchor

  while (start > 0 && overlaps(start - 1)) {
    start--
  }
  while (end < boxes.length - 1 && overlaps(end + 1)) {
    end++
  }

  return { start, end }
}

/** Turn a path into the boxes and line to draw over the capture being viewed. */
export const buildTrail = (
  path: PathFrame[],
  activeCaptureId?: string,
  /** When the capture on screen holds no frame of the track, the only thing that can say
   * whether a frame comes before or after it is its timestamp. */
  activeTimestamp?: Date | null
): Trail => {
  const anchor = path.findIndex((frame) => frame.captureId === activeCaptureId)
  const boxes = path.map(frameBox)
  const anchorBox = boxes[anchor]
  const found =
    anchor !== -1 && anchorBox
      ? findRest(boxes, anchor, anchorBox)
      : { start: anchor, end: anchor }
  const run =
    found.end - found.start + 1 >= REST_MIN_DETECTIONS
      ? found
      : { start: anchor, end: anchor }
  const rest =
    anchorBox && run.end > run.start
      ? {
          ...anchorBox,
          activeIndex: anchor - run.start,
          frames: path.slice(run.start, run.end + 1),
        }
      : undefined
  const inRest = (index: number) =>
    anchor !== -1 && index >= run.start && index <= run.end

  // A resting run joins the line at the one box drawn for it.
  const points = path.reduce((collected: string[], frame, index) => {
    const centre = bboxToPercentCentre(
      frame.bbox,
      frame.captureWidth,
      frame.captureHeight
    )

    if (centre && (!inRest(index) || index === anchor)) {
      collected.push(`${centre.x},${centre.y}`)
    }

    return collected
  }, [])

  const ghosts = path.reduce((collected: Ghost[], frame, index) => {
    const box = boxes[index]
    // With no frame of the track on the capture being viewed there is nothing to measure
    // from, so the track's own order stands in. It starts at one either way: a distance of
    // zero would draw a frame more solidly than the ceiling allows.
    const distance =
      anchor === -1
        ? index + 1
        : index < run.start
        ? run.start - index
        : index - run.end

    if (!box || inRest(index) || distance > MAX_GHOST_BOXES / 2) {
      return collected
    }

    collected.push({
      ...box,
      distance,
      frame,
      id: frame.detectionId,
      isEarlier:
        anchor !== -1
          ? index < anchor
          : !!activeTimestamp &&
            !!frame.timestamp &&
            frame.timestamp < activeTimestamp,
      offsetSeconds:
        activeTimestamp && frame.timestamp
          ? Math.round(
              (frame.timestamp.getTime() - activeTimestamp.getTime()) / 1000
            )
          : null,
      opacity: Math.max(
        MIN_GHOST_OPACITY,
        MAX_GHOST_OPACITY - (distance - 1) * OPACITY_FALLOFF
      ),
      position: index + 1,
      zIndex: MAX_GHOST_BOXES - distance,
    })

    return collected
  }, [])

  return {
    ghosts,
    points: points.length > 1 ? points.join(' ') : '',
    rest,
    // The frame being viewed is drawn by its own live box, so it counts as shown.
    shownCount:
      ghosts.length + (rest ? rest.frames.length : anchor === -1 ? 0 : 1),
    total: path.length,
  }
}
