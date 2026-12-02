import { SEARCH_PARAMS } from './search-params'

/**
 * Links that are copied from the session page.
 *
 * Each one starts from the session's own address and carries only what it points at.
 * The page's current URL also holds every other occurrence the reader happened to have
 * selected, and none of that belongs in a link handed to someone else.
 */
const buildLink = (href: string, params: [string, string | undefined][]) => {
  const url = new URL(href)
  url.search = ''
  url.hash = ''
  params.forEach(([key, value]) => {
    if (value) {
      url.searchParams.set(key, value)
    }
  })

  return url.toString()
}

/** The session itself, on its first capture with nothing selected. */
export const buildSessionLink = (href: string) => buildLink(href, [])

/**
 * One detection, on the capture it sits on.
 *
 * A detection keeps its id when occurrences are merged or split, so the link still opens
 * the right box later. The occurrence on the link is the one that held the detection when
 * the link was made; the page selects whichever occurrence holds it now.
 */
export const buildDetectionLink = (
  href: string,
  {
    captureId,
    detectionId,
    occurrenceId,
  }: { captureId?: string; detectionId: string; occurrenceId?: string }
) =>
  buildLink(href, [
    [SEARCH_PARAMS.CAPTURE, captureId],
    [SEARCH_PARAMS.OCCURRENCE, occurrenceId],
    [SEARCH_PARAMS.DETECTION, detectionId],
  ])

/** One occurrence, selected on a capture of the session with its details open. */
export const buildOccurrenceLink = (
  href: string,
  { captureId, occurrenceId }: { captureId?: string; occurrenceId: string }
) =>
  buildLink(href, [
    [SEARCH_PARAMS.CAPTURE, captureId],
    [SEARCH_PARAMS.OCCURRENCE, occurrenceId],
    [SEARCH_PARAMS.DETAILS, occurrenceId],
  ])
