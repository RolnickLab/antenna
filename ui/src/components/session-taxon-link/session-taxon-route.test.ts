import { getSessionTaxonRoute } from './session-taxon-route'

// The real constants read import.meta, which Jest cannot parse. The test pins the
// query parameter names, which the occurrence list and its API both read.
jest.mock('utils/constants', () => ({
  APP_ROUTES: {
    OCCURRENCES: (p: { projectId: string }) =>
      `/projects/${p.projectId}/occurrences`,
  },
}))

describe('getSessionTaxonRoute', () => {
  it('opens the occurrence list filtered by both the session and the taxon', () => {
    const route = getSessionTaxonRoute({
      projectId: '1',
      sessionId: '2',
      taxonId: '3',
    })
    const [path, query] = route.split('?')
    const params = new URLSearchParams(query)

    expect(path).toBe('/projects/1/occurrences')
    expect(params.get('event')).toBe('2')
    expect(params.get('taxon')).toBe('3')
  })
})
