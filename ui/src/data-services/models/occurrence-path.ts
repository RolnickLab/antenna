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

/**
 * One frame of an occurrence's path. The capture's dimensions travel with the box
 * because the box is measured in that capture's pixel space, which need not match
 * the capture being drawn on.
 */
export interface PathFrame {
  /** Empty when the detection has no box; the geometry helpers skip such frames. */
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
