import { PathFrame } from 'data-services/models/occurrence-path'

export type TrackPosition =
  | { kind: 'frame'; index: number }
  | { kind: 'between'; before: number }
  | { kind: 'before-first' }
  | { kind: 'after-last' }

export interface TrackNavigation {
  first?: PathFrame
  last?: PathFrame
  next?: PathFrame
  position?: TrackPosition
  previous?: PathFrame
  total: number
}

/**
 * Where a capture sits in an occurrence's path, and the frames the step buttons go to.
 *
 * The path is in path order: earliest first, undated frames last. On a capture that holds
 * a frame, previous and next step along that order. On a capture the path skips, they go
 * by time to the nearest dated frame on either side.
 */
export const getTrackNavigation = ({
  captureDate,
  captureId,
  path,
}: {
  captureDate?: Date
  captureId?: string
  path: PathFrame[]
}): TrackNavigation => {
  const total = path.length
  const first = path[0]
  const last = path[total - 1]
  const index = captureId
    ? path.findIndex((frame) => frame.captureId === captureId)
    : -1

  if (index >= 0) {
    return {
      first,
      last,
      next: path[index + 1],
      position: { kind: 'frame', index: index + 1 },
      previous: path[index - 1],
      total,
    }
  }

  const dated = path.filter(
    (frame): frame is PathFrame & { timestamp: Date } => !!frame.timestamp
  )

  if (!captureDate || !dated.length) {
    return { first, last, total }
  }

  const time = captureDate.getTime()
  const before = dated.filter((frame) => frame.timestamp.getTime() < time)
  let position: TrackPosition = { kind: 'between', before: before.length }

  if (before.length === 0) {
    position = { kind: 'before-first' }
  } else if (before.length === dated.length) {
    position = { kind: 'after-last' }
  }

  return {
    first,
    last,
    next: dated.find((frame) => frame.timestamp.getTime() > time),
    position,
    previous: before[before.length - 1],
    total,
  }
}
