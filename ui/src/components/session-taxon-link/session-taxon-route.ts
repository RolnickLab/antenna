import { APP_ROUTES } from 'utils/constants'
import { getAppRoute } from 'utils/getAppRoute'

/**
 * The occurrence list filtered to one taxon within one session. The list shows both
 * filters as active, so the reader can widen the search by clearing either one.
 */
export const getSessionTaxonRoute = ({
  projectId,
  sessionId,
  taxonId,
}: {
  projectId: string
  sessionId: string
  taxonId: string
}) =>
  getAppRoute({
    to: APP_ROUTES.OCCURRENCES({ projectId }),
    filters: { event: sessionId, taxon: taxonId },
  })
