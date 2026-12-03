import { useSearchParams } from 'react-router-dom'

const DETECTION_PARAM = 'detection'
const OCCURRENCE_PARAM = 'occurrence'

/**
 * A link to the page you are on, pointed at one detection.
 *
 * A detection's id never changes, while the occurrence it belongs to can (for example
 * after reprocessing). A link built on the detection therefore still opens the right box.
 * The link keeps the current URL, so the capture travels with it. It selects only the
 * detection's own occurrence, not every occurrence the sender has selected.
 */
export const buildDetectionLink = (
  href: string,
  detectionId: string,
  occurrenceId?: string
) => {
  const url = new URL(href)
  url.searchParams.delete(OCCURRENCE_PARAM)
  if (occurrenceId) {
    url.searchParams.set(OCCURRENCE_PARAM, occurrenceId)
  }
  url.searchParams.set(DETECTION_PARAM, detectionId)

  return url.toString()
}

/** The detection a link points at, if the URL names one. */
export const useActiveDetection = () => {
  const [searchParams] = useSearchParams()

  return { activeDetectionId: searchParams.get(DETECTION_PARAM) ?? undefined }
}
