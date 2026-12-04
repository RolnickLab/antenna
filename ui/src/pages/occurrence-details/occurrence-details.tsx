import {
  BlueprintCollection,
  BlueprintItem,
} from 'components/blueprint-collection/blueprint-collection'
import { ErrorState } from 'components/error-state/error-state'
import { TaxonDetails } from 'components/taxon-details/taxon-details'
import {
  DETECTIONS_PER_PAGE,
  useOccurrenceDetections,
} from 'data-services/hooks/occurrences/useOccurrenceDetections'
import { useOccurrenceHistory } from 'data-services/hooks/occurrences/useOccurrenceHistory'
import {
  convertDetectionInfo,
  OccurrenceDetails as Occurrence,
} from 'data-services/models/occurrence-details'
import { ChevronLeftIcon, ChevronRightIcon, SearchIcon } from 'lucide-react'
import {
  BasicTooltip,
  Box,
  Button,
  CodeBlock,
  IdentificationScore,
  InfoBlockField,
  InfoBlockFieldValue,
  Tabs,
} from 'nova-ui-kit'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { APP_ROUTES } from 'utils/constants'
import { getAppRoute } from 'utils/getAppRoute'
import { STRING, translate } from 'utils/language'
import { UserPermission } from 'utils/user/types'
import { useUser } from 'utils/user/userContext'
import { useUserInfo } from 'utils/user/userInfoContext'
import { Agree } from './agree/agree'
import { IdQuickActions } from './id-quick-actions/id-quick-actions'
import { OccurrenceTimeline } from './history/occurrence-timeline'
import styles from './occurrence-details.module.scss'
import { StatusLabel } from './status-label/status-label'
import { SuggestId } from './suggest-id/suggest-id'

export const TABS = {
  FIELDS: 'fields',
  IDENTIFICATION: 'identification',
  RAW: 'raw',
}

export const OccurrenceDetails = ({
  occurrence,
  selectedTab,
  setSelectedTab,
}: {
  occurrence: Occurrence
  selectedTab?: string
  setSelectedTab: (selectedTab?: string) => void
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const {
    user: { loggedIn },
  } = useUser()
  const { userInfo } = useUserInfo()
  const { pathname } = useLocation()
  const { projectId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [suggestIdOpen, setSuggestIdOpen] = useState(false)
  const history = useOccurrenceHistory({
    occurrenceId: occurrence.id,
    projectId,
  })
  const canUpdate = occurrence.userPermissions.includes(UserPermission.Update)

  const [detectionsPage, setDetectionsPage] = useState(0)
  // A dialog can show another occurrence in the same component; start it on its first page.
  // Keep the last known count while a page loads or fails, so the pager stays and a reader can go back.
  const knownTotal = useRef(0)
  useEffect(() => {
    setDetectionsPage(0)
    knownTotal.current = 0
  }, [occurrence.id])
  const {
    detections,
    total: detectionsTotal,
    error: detectionsError,
  } = useOccurrenceDetections({
    occurrenceId: occurrence.id,
    page: detectionsPage,
    projectId,
  })
  if (detectionsTotal) {
    knownTotal.current = detectionsTotal
  }
  const shownTotal = detectionsTotal || knownTotal.current
  const detectionsPageCount = Math.ceil(shownTotal / DETECTIONS_PER_PAGE)

  const blueprintItems = useMemo(
    () =>
      detections?.length
        ? detections
            .map(convertDetectionInfo)
            .filter(
              (item): item is BlueprintItem & { captureId: string } => !!item
            )
            .map((item) => ({
              ...item,
              to:
                !occurrence.sessionId ||
                pathname.includes(
                  APP_ROUTES.SESSIONS({ projectId: projectId as string })
                )
                  ? undefined
                  : getAppRoute({
                      to: APP_ROUTES.SESSION_DETAILS({
                        projectId: projectId as string,
                        sessionId: occurrence.sessionId,
                      }),
                      filters: {
                        occurrence: occurrence.id,
                        capture: item.captureId,
                      },
                    }),
            }))
        : [],
    [detections, occurrence, pathname, projectId]
  )

  const fields = [
    {
      label: translate(STRING.FIELD_LABEL_DEPLOYMENT),
      value: occurrence.deploymentLabel,
      to: occurrence.deploymentId
        ? APP_ROUTES.DEPLOYMENT_DETAILS({
            projectId: projectId as string,
            deploymentId: occurrence.deploymentId,
          })
        : undefined,
    },
    {
      label: translate(STRING.FIELD_LABEL_SESSION),
      value: occurrence.sessionLabel,
      to:
        !occurrence.sessionId ||
        pathname.includes(
          APP_ROUTES.SESSIONS({ projectId: projectId as string })
        )
          ? undefined
          : getAppRoute({
              to: APP_ROUTES.SESSION_DETAILS({
                projectId: projectId as string,
                sessionId: occurrence.sessionId,
              }),
              filters: { occurrence: occurrence.id },
            }),
    },
    {
      label: translate(STRING.FIELD_LABEL_DATE),
      value: occurrence.dateLabel,
    },
    {
      label: translate(STRING.FIELD_LABEL_TIME),
      value: occurrence.timeLabel,
    },
  ]

  return (
    <div className={styles.wrapper} ref={containerRef}>
      <Helmet>
        <meta name="og:image" content={occurrence.images[0]?.src} />
      </Helmet>
      <div className={styles.header}>
        <TaxonDetails
          onTaxonClick={(id) =>
            navigate(
              getAppRoute({
                to: APP_ROUTES.TAXON_DETAILS({
                  projectId: projectId as string,
                  taxonId: id,
                }),
              })
            )
          }
          size="lg"
          taxon={occurrence.determinationTaxon}
        />
        <div className={styles.taxonActions}>
          {occurrence.determinationScore !== undefined ? (
            <BasicTooltip
              content={
                occurrence.determinationVerified
                  ? translate(STRING.VERIFIED_BY, {
                      name: occurrence.determinationVerifiedBy?.name,
                    })
                  : translate(STRING.MACHINE_PREDICTION_SCORE, {
                      score: `${occurrence.determinationScore}`,
                    })
              }
            >
              <IdentificationScore
                confirmed={occurrence.determinationVerified}
                confidenceScore={occurrence.determinationScore}
              />
            </BasicTooltip>
          ) : null}
          {canUpdate && (
            <>
              <Agree
                agreed={userInfo ? occurrence.userAgreed(userInfo.id) : false}
                agreeWith={{
                  identificationId: occurrence.determinationIdentificationId,
                  predictionId: occurrence.determinationPredictionId,
                }}
                applied
                occurrenceId={occurrence.id}
                taxonId={occurrence.determinationTaxon.id}
              />
              <Button
                onClick={() => {
                  setSelectedTab(TABS.IDENTIFICATION)
                  setSuggestIdOpen(true)
                }}
                size="small"
                variant="outline"
              >
                <SearchIcon className="w-4 h-4" />
                <span>{translate(STRING.SUGGEST_ID)}</span>
              </Button>
              <IdQuickActions
                occurrenceIds={[occurrence.id]}
                occurrenceTaxa={[occurrence.determinationTaxon]}
              />
            </>
          )}
          {!canUpdate && !loggedIn && (
            <Button
              onClick={() =>
                navigate(APP_ROUTES.LOGIN, {
                  state: {
                    to: {
                      pathname: location.pathname,
                      search: location.search,
                    },
                  },
                })
              }
              size="small"
              variant="outline"
            >
              Login to suggest ID
            </Button>
          )}
        </div>
      </div>
      <div className={styles.content}>
        <div className={styles.infoWrapper}>
          <div className={styles.infoContainer}>
            <div className={styles.fields}>
              <Tabs.Root value={selectedTab} onValueChange={setSelectedTab}>
                <Tabs.List>
                  <Tabs.Trigger
                    value={TABS.FIELDS}
                    label={translate(STRING.TAB_ITEM_FIELDS)}
                  />
                  <Tabs.Trigger
                    value={TABS.IDENTIFICATION}
                    label={translate(STRING.TAB_ITEM_IDENTIFICATION)}
                  />
                  <Tabs.Trigger value={TABS.RAW} label="Raw" />
                </Tabs.List>
                <Tabs.Content value={TABS.FIELDS}>
                  <div className="grid gap-6">
                    {fields.map((field, index) => (
                      <InfoBlockField key={index} label={field.label}>
                        <InfoBlockFieldValue
                          value={field.value}
                          to={field.to}
                        />
                      </InfoBlockField>
                    ))}
                  </div>
                </Tabs.Content>
                <Tabs.Content value={TABS.IDENTIFICATION}>
                  <div className={styles.identifications}>
                    {suggestIdOpen && (
                      <Box className="p-0 relative">
                        <StatusLabel label={translate(STRING.NEW_ID)} />
                        <SuggestId
                          occurrenceIds={[occurrence.id]}
                          onCancel={() => setSuggestIdOpen(false)}
                        />
                      </Box>
                    )}

                    <OccurrenceTimeline
                      currentUser={userInfo}
                      entries={history.entries}
                      error={history.error}
                      isLoading={history.isLoading}
                      occurrence={occurrence}
                    />
                  </div>
                </Tabs.Content>
                <Tabs.Content value={TABS.RAW}>
                  <div className="flex flex-col gap-4">
                    <CodeBlock
                      className="flex items-center"
                      externalLink={occurrence.endpointURL}
                      snippet={`GET ${occurrence.endpointURL}`}
                    />
                    <CodeBlock snippet={occurrence.rawData} />
                  </div>
                </Tabs.Content>
              </Tabs.Root>
            </div>
          </div>
        </div>
        <div className={styles.blueprintWrapper}>
          <div className={styles.blueprintContainer}>
            <BlueprintCollection showLicenseInfo={blueprintItems.length > 0}>
              {detectionsPageCount > 1 ? (
                <div className="flex items-center justify-between gap-1 pb-2">
                  <span className="body-small text-muted-foreground">
                    {translate(STRING.TRACK_FRAMES_RANGE, {
                      start: detectionsPage * DETECTIONS_PER_PAGE + 1,
                      end: Math.min(
                        (detectionsPage + 1) * DETECTIONS_PER_PAGE,
                        shownTotal
                      ),
                      total: shownTotal,
                    })}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      aria-label={translate(STRING.TRACK_FRAMES_PAGE_EARLIER)}
                      disabled={detectionsPage === 0}
                      onClick={() => setDetectionsPage(detectionsPage - 1)}
                      size="icon"
                      title={translate(STRING.TRACK_FRAMES_PAGE_EARLIER)}
                      variant="ghost"
                    >
                      <ChevronLeftIcon className="w-4 h-4" />
                    </Button>
                    <Button
                      aria-label={translate(STRING.TRACK_FRAMES_PAGE_LATER)}
                      disabled={detectionsPage >= detectionsPageCount - 1}
                      onClick={() => setDetectionsPage(detectionsPage + 1)}
                      size="icon"
                      title={translate(STRING.TRACK_FRAMES_PAGE_LATER)}
                      variant="ghost"
                    >
                      <ChevronRightIcon className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ) : null}
              {detectionsError ? (
                <ErrorState compact error={detectionsError} />
              ) : null}
              {blueprintItems.map((item) => (
                <BlueprintItem key={item.id} item={item} />
              ))}
            </BlueprintCollection>
          </div>
        </div>
      </div>
    </div>
  )
}
