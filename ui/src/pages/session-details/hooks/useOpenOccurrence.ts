import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SEARCH_PARAMS } from './search-params'

/**
 * The occurrence whose details dialog is open on the session page.
 *
 * Kept in the URL, so a copied occurrence link opens the same dialog for the next reader.
 */
export const useOpenOccurrence = () => {
  const [searchParams, setSearchParams] = useSearchParams()

  const openOccurrenceId = searchParams.get(SEARCH_PARAMS.DETAILS) ?? undefined

  const setOpenOccurrenceId = useCallback(
    (occurrenceId?: string) => {
      if (occurrenceId) {
        searchParams.set(SEARCH_PARAMS.DETAILS, occurrenceId)
      } else {
        searchParams.delete(SEARCH_PARAMS.DETAILS)
      }

      setSearchParams(searchParams, { replace: true })
    },
    [searchParams, setSearchParams]
  )

  return { openOccurrenceId, setOpenOccurrenceId }
}
