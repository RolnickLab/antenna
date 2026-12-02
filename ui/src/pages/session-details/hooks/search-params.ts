/**
 * The session page's URL parameters, kept in one list so the links that are copied from
 * the page and the hooks that read them back always agree on the names.
 */
export const SEARCH_PARAMS = {
  CAPTURE: 'capture',
  /** The occurrence whose details dialog is open. */
  DETAILS: 'details',
  DETECTION: 'detection',
  OCCURRENCE: 'occurrence',
} as const
