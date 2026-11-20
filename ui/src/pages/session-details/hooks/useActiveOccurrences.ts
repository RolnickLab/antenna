import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SEARCH_PARAMS } from './search-params'

const SEARCH_PARAM_KEY = SEARCH_PARAMS.OCCURRENCE

export const useActiveOccurrences = () => {
  const [searchParams, setSearchParams] = useSearchParams()

  const activeOccurrences = searchParams.getAll(SEARCH_PARAM_KEY)

  const setActiveOccurrences = useCallback(
    (occurrences: string[]) => {
      searchParams.delete(SEARCH_PARAM_KEY)
      occurrences.forEach((o) => searchParams.append(SEARCH_PARAM_KEY, o))
      setSearchParams(searchParams, { replace: true })
    },
    [searchParams, setSearchParams]
  )

  return { activeOccurrences, setActiveOccurrences }
}
