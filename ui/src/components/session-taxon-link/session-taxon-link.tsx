import { createContext, ReactNode, useContext } from 'react'
import { getSessionTaxonRoute } from './session-taxon-route'

type SessionScope = { projectId: string; sessionId?: string }

/**
 * The session that taxon names below this provider belong to. Rows that show a name
 * deep inside occurrence details read it here instead of having it passed down.
 */
const SessionScopeContext = createContext<SessionScope | undefined>(undefined)

export const SessionScopeProvider = ({
  children,
  projectId,
  sessionId,
}: SessionScope & { children: ReactNode }) => (
  <SessionScopeContext.Provider value={{ projectId, sessionId }}>
    {children}
  </SessionScopeContext.Provider>
)

/** The session-filtered list for a taxon, or undefined outside a session. */
export const useSessionTaxonRoute = (taxonId?: string) => {
  const scope = useContext(SessionScopeContext)

  if (!scope?.sessionId || !taxonId) {
    return undefined
  }

  return getSessionTaxonRoute({
    projectId: scope.projectId,
    sessionId: scope.sessionId,
    taxonId,
  })
}
