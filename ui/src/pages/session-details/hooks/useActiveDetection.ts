import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SEARCH_PARAMS } from './search-params'

const SEARCH_PARAM_KEY = SEARCH_PARAMS.DETECTION

/**
 * The detection a link points at, which is the one handle that survives regrouping.
 *
 * A link built on an occurrence rots as soon as that detection is merged, split or
 * extended into a different occurrence. A detection's id never changes, so a link built
 * on one still opens the right box on the right capture, whatever track it now belongs to.
 */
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
