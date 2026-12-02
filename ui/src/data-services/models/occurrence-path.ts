import { getFormatedTimeString } from 'utils/date/getFormatedTimeString/getFormatedTimeString'

/**
 * One detection as the occurrence detail serves it. Only the fields a path reads are
 * listed; the detail also nests each detection's classifications.
 */
export interface ServerOccurrenceDetection {
  bbox: number[] | null
  capture: {
    id: number
    height: number | null
    width: number | null
  } | null
  id: number
  timestamp: string | null
  url: string | null
}

/** One frame of a track, as the track navigation reads it. */
export interface TrackFrame {
  bbox: number[]
  /** Stored dimensions of this frame's own capture, which its bbox is measured in. */
  captureHeight?: number
  captureId?: string
  captureWidth?: number
  cropUrl?: string
  id: string
  timestamp: Date
  timeLabel: string
}

/**
 * One frame of an occurrence's path. The capture's dimensions travel with the box
 * because the box is measured in that capture's pixel space, which need not match
 * the capture being drawn on.
 */
export interface PathFrame {
  bbox: number[]
  captureHeight: number | null
  captureId: string
  captureWidth: number | null
  /** The detection's crop, absent until one has been generated. */
  cropUrl?: string
  detectionId: string
  timestamp: Date | null
}

const sortTime = (frame: PathFrame) =>
  frame.timestamp?.getTime() ?? Number.MAX_SAFE_INTEGER

/** An occurrence's detections as its path, earliest first; undated frames go last. */
export const convertPath = (
  detections: ServerOccurrenceDetection[]
): PathFrame[] =>
  detections
    .filter((detection) => !!detection.capture)
    .map((detection) => ({
      bbox: detection.bbox ?? [],
      captureHeight: detection.capture?.height ?? null,
      captureId: `${detection.capture?.id}`,
      captureWidth: detection.capture?.width ?? null,
      cropUrl: detection.url ?? undefined,
      detectionId: `${detection.id}`,
      timestamp: detection.timestamp ? new Date(detection.timestamp) : null,
    }))
    .sort((f1, f2) => sortTime(f1) - sortTime(f2))

/** A path as the track navigation reads it: newest first, undated frames at the epoch. */
export const getTrackFrames = (path: PathFrame[]): TrackFrame[] =>
  path
    .map((frame) => {
      const timestamp = frame.timestamp ?? new Date(0)

      return {
        bbox: frame.bbox,
        captureHeight: frame.captureHeight ?? undefined,
        captureId: frame.captureId,
        captureWidth: frame.captureWidth ?? undefined,
        cropUrl: frame.cropUrl,
        id: frame.detectionId,
        timestamp,
        timeLabel: getFormatedTimeString({
          date: timestamp,
          options: { second: true },
        }),
      }
    })
    .sort((f1, f2) => f2.timestamp.getTime() - f1.timestamp.getTime())
