import { useSearchParams } from 'react-router-dom'
import { SEARCH_PARAMS } from './search-params'

const SEARCH_PARAM_KEY = SEARCH_PARAMS.CAPTURE

export const useActiveCaptureId = (defaultValue?: string) => {
  const [searchParams, setSearchParams] = useSearchParams()

  const activeCaptureId = searchParams.get(SEARCH_PARAM_KEY) ?? defaultValue

  const setActiveCaptureId = (captureId: string) => {
    searchParams.delete(SEARCH_PARAM_KEY)
    searchParams.set(SEARCH_PARAM_KEY, captureId)
    setSearchParams(searchParams, { replace: true })
  }

  return { activeCaptureId, setActiveCaptureId }
}
