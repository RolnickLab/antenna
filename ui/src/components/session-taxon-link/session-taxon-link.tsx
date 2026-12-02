import { ListFilterIcon } from 'lucide-react'
import { BasicTooltip, buttonVariants } from 'nova-ui-kit'
import { cn } from 'nova-ui-kit/utils'
import { createContext, ReactNode, useContext } from 'react'
import { Link } from 'react-router-dom'
import { STRING, translate } from 'utils/language'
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

/**
 * A small icon link beside a taxon name that already links to the taxon's own page.
 * It opens the occurrences of that taxon in the same session.
 */
export const SessionTaxonLink = ({
  taxonId,
  taxonName,
  to,
}: {
  taxonId?: string
  taxonName: string
  /** Overrides the route read from the surrounding session scope. */
  to?: string
}) => {
  const scopedRoute = useSessionTaxonRoute(taxonId)
  const route = to ?? scopedRoute

  if (!route) {
    return null
  }

  const label = translate(STRING.TAXON_IN_SESSION, { name: taxonName })

  return (
    <BasicTooltip asChild content={label}>
      <Link
        aria-label={label}
        className={cn(
          buttonVariants({ size: 'icon', variant: 'ghost' }),
          'shrink-0'
        )}
        to={route}
      >
        <ListFilterIcon className="w-4 h-4" />
      </Link>
    </BasicTooltip>
  )
}
