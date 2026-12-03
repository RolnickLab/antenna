import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'

const SEARCH_PARAM_KEY = 'detection'

/**
 * A link to the page you are on, pointed at one detection.
 *
 * A detection's id never changes, while the occurrence it belongs to can (for example
 * after reprocessing). A link built on the detection therefore still opens the right box.
 * The link keeps the current URL, so the capture travels with it.
 */
export const buildDetectionLink = (href: string, detectionId: string) => {
  const url = new URL(href)
  url.searchParams.set(SEARCH_PARAM_KEY, detectionId)

  return url.toString()
}

/** The detection named in the URL, and a setter that keeps the rest of the URL. */
export const useActiveDetection = () => {
  const [searchParams, setSearchParams] = useSearchParams()

  const activeDetectionId = searchParams.get(SEARCH_PARAM_KEY) ?? undefined

  const setActiveDetectionId = useCallback(
    (detectionId?: string) => {
      if (detectionId) {
        searchParams.set(SEARCH_PARAM_KEY, detectionId)
      } else {
        searchParams.delete(SEARCH_PARAM_KEY)
      }

      setSearchParams(searchParams, { replace: true })
    },
    [searchParams, setSearchParams]
  )

  return { activeDetectionId, setActiveDetectionId }
}
