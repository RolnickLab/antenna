import { API_ROUTES, API_URL } from 'data-services/constants'
import { useAuthorizedQuery } from '../auth/useAuthorizedQuery'

/** How many of an occurrence's detections the detail page loads. */
export const DETECTIONS_PER_PAGE = 20

/**
 * The first page of an occurrence's detections, in capture order, each with its capture and
 * classifications, and the total count. The occurrence detail does not list them, so a long
 * track opens fast.
 */
export const useOccurrenceDetections = ({
  occurrenceId,
  projectId,
}: {
  occurrenceId: string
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
  })
  if (projectId) {
    params.set('project_id', projectId)
  }
  const { data, isLoading, error } = useAuthorizedQuery<{
    count: number
    results: any[]
  }>({
    enabled: !!projectId,
    queryKey: [API_ROUTES.DETECTIONS, projectId, occurrenceId],
    url: `${API_URL}/${API_ROUTES.DETECTIONS}/?${params}`,
  })

  return {
    detections: data?.results,
    total: data?.count ?? 0,
    isLoading,
    error,
  }
}
