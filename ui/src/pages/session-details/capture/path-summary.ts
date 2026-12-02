import { PathFrame } from 'data-services/models/occurrence-path'

export interface PathSummary {
  count: number
  /** When the last dated detection was captured. */
  end?: Date
  /** When the first dated detection was captured. */
  start?: Date
}

/**
 * How many detections an occurrence has, and when the first and the last of them were
 * captured. Reads a path in the order the path hook returns it: earliest first.
 */
export const summarizePath = (path: PathFrame[]): PathSummary => {
  const times = path
    .map((frame) => frame.timestamp)
    .filter((timestamp): timestamp is Date => !!timestamp)

  return {
    count: path.length,
    end: times.length ? times[times.length - 1] : undefined,
    start: times.length ? times[0] : undefined,
  }
}
