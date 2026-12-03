import { API_ROUTES, API_URL } from 'data-services/constants'
import { useAuthorizedQuery } from '../auth/useAuthorizedQuery'

/** How many detections one page of an occurrence's detections holds. */
export const DETECTIONS_PER_PAGE = 20

/**
 * One page of an occurrence's detections, in capture order, each with its capture and
 * classifications. The occurrence detail does not list them, so a long track opens fast.
 */
export const useOccurrenceDetections = ({
  occurrenceId,
  page,
  projectId,
}: {
  occurrenceId: string
  page: number
  projectId?: string
}): {
  detections?: any[]
  total: number
  isLoading: boolean
  error?: unknown
} => {
  const params = new URLSearchParams({
    occurrence: occurrenceId,
    limit: `${DETECTIONS_PER_PAGE}`,
    offset: `${page * DETECTIONS_PER_PAGE}`,
  })
  if (projectId) {
    params.set('project_id', projectId)
  }
  const { data, isLoading, error } = useAuthorizedQuery<{
    count: number
    results: any[]
  }>({
    enabled: !!projectId,
    queryKey: [API_ROUTES.DETECTIONS, occurrenceId, page],
    url: `${API_URL}/${API_ROUTES.DETECTIONS}/?${params}`,
  })

  return {
    detections: data?.results,
    total: data?.count ?? 0,
    isLoading,
    error,
  }
}
