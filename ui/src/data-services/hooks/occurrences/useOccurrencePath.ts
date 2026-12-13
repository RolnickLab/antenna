import { API_ROUTES, API_URL } from 'data-services/constants'
import {
  convertPath,
  PathFrame,
  ServerOccurrenceDetection,
} from 'data-services/models/occurrence-path'
import { useMemo } from 'react'
import { useAuthorizedQuery } from '../auth/useAuthorizedQuery'

/**
 * Where an occurrence was in every frame it appears in, earliest first.
 *
 * `enabled` is the point of this hook: a session holds thousands of occurrences and
 * a path is only worth fetching when a person asks for one. Once fetched it is kept,
 * so stepping between captures redraws the same path rather than requesting it again.
 *
 * The path is read from the occurrence detail, which lists every detection with its
 * box and capture. The project's default filters are skipped, because a box on a
 * capture can belong to an occurrence those filters hide from lists.
 */
export const useOccurrencePath = (
  occurrenceId?: string,
  enabled?: boolean
): {
  path?: PathFrame[]
  isLoading: boolean
  isFetching: boolean
  error?: unknown
  refetch: () => void
} => {
  const { data, isLoading, isFetching, error, refetch } = useAuthorizedQuery<{
    detections: ServerOccurrenceDetection[]
  }>({
    enabled: !!occurrenceId && !!enabled,
    queryKey: [API_ROUTES.OCCURRENCES, occurrenceId, 'path'],
    staleTime: Infinity,
    url: `${API_URL}/${API_ROUTES.OCCURRENCES}/${occurrenceId}/?apply_defaults=false`,
  })

  const path = useMemo(
    () => (data ? convertPath(data.detections ?? []) : undefined),
    [data]
  )

  return {
    path,
    isLoading: !!occurrenceId && !!enabled && isLoading,
    isFetching,
    error,
    refetch,
  }
}
