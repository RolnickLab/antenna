import { ErrorState } from 'components/error-state/error-state'
import { SessionTaxonLink } from 'components/session-taxon-link/session-taxon-link'
import { TaxonDetails } from 'components/taxon-details/taxon-details'
import { useClassificationDetails } from 'data-services/hooks/identifications/useClassificationDetails'
import {
  MachinePrediction as Identification,
  OccurrenceDetails as Occurrence,
} from 'data-services/models/occurrence-details'
import { Taxon } from 'data-services/models/taxa'
import { Loader2 } from 'lucide-react'
import {
  BasicTooltip,
  Collapsible,
  IdentificationCard,
  IdentificationDetails,
  IdentificationScore,
} from 'nova-ui-kit'
import { ReactNode, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { APP_ROUTES } from 'utils/constants'
import { getFormatedDateTimeString } from 'utils/date/getFormatedDateTimeString/getFormatedDateTimeString'
import { getAppRoute } from 'utils/getAppRoute'
import { STRING, translate } from 'utils/language'
import { ServerModelRef } from 'utils/model-references'
import { UserInfo, UserPermission } from 'utils/user/types'
import { Agree } from '../agree/agree'
import { ModelRefValue } from 'components/model-ref-value/model-ref-value'
import { HistoryStats } from './history-stats'
import machineAvatar from './machine-avatar.svg'

export const MachinePrediction = ({
  avatar,
  avatarTooltip,
  children,
  currentUser,
  identification,
  job,
  occurrence,
  onTitleClick,
  readOnly,
  subTitle,
  timestamp,
  title,
}: {
  /** Header overrides for a card that shows a run's prediction rather than a classifier's. */
  avatar?: ReactNode
  avatarTooltip?: string
  /** Details shown below the other predictions when the card is expanded. */
  children?: ReactNode
  currentUser?: UserInfo
  identification: Identification
  /** The job that wrote the prediction, shown as a row when the history names one. */
  job?: ServerModelRef
  occurrence: Occurrence
  /** Replaces opening the classifier's page, for a card that belongs to another algorithm. */
  onTitleClick?: () => void
  /** Shows the prediction and its score without the agree action or the runner-up predictions. */
  readOnly?: boolean
  /** Replaces the terminal/intermediate label. */
  subTitle?: string
  timestamp?: string
  title?: string
}) => {
  const navigate = useNavigate()
  const { projectId } = useParams()

  return (
    <CollapsibleResultCard
      avatar={avatar ?? <img alt="" src={machineAvatar} />}
      avatarTooltip={avatarTooltip ?? translate(STRING.MACHINE_PREDICTION)}
      firstRow={
        readOnly ? (
          <PredictionRow
            applied={identification.applied}
            score={identification.score}
            taxon={identification.taxon}
          />
        ) : (
          <AgreeablePredictionRow
            applied={identification.applied}
            currentUser={currentUser}
            occurrence={occurrence}
            predictionId={identification.id}
            score={identification.score}
            taxon={identification.taxon}
          />
        )
      }
      onTitleClick={
        onTitleClick ??
        (identification.algorithm
          ? () =>
              navigate(
                APP_ROUTES.ALGORITHM_DETAILS({
                  projectId: projectId as string,
                  algorithmId: identification.algorithm?.id,
                })
              )
          : undefined)
      }
      subTitle={
        subTitle ??
        (identification.terminal
          ? translate(STRING.TERMINAL_CLASSIFICATION)
          : translate(STRING.INTERMEDIATE_CLASSIFICATION))
      }
      timestamp={timestamp ?? identification.createdAt}
      title={
        title ??
        identification.algorithm?.name ??
        translate(STRING.MACHINE_SUGGESTION)
      }
    >
      {(open) => (
        <>
          {readOnly ? null : (
            <MorePredictions
              currentUser={currentUser}
              occurrence={occurrence}
              open={open}
              predictionId={identification.id}
              shownTaxonId={identification.taxon.id}
              showEmpty={!children}
            />
          )}
          {job ? (
            <HistoryStats
              stats={[
                {
                  label: translate(STRING.FIELD_LABEL_JOB),
                  value: (
                    <ModelRefValue
                      projectId={projectId as string}
                      reference={job}
                    />
                  ),
                },
              ]}
            />
          ) : null}
          {children}
        </>
      )}
    </CollapsibleResultCard>
  )
}

/**
 * A timeline card that is closed by default and opens to show its details. The first row stays
 * visible; the details render inside the collapsible content and receive the open state.
 */
export const CollapsibleResultCard = ({
  avatar,
  avatarTooltip,
  children,
  firstRow,
  onTitleClick,
  subTitle,
  timestamp,
  title,
}: {
  avatar: ReactNode
  avatarTooltip: string
  children: (open: boolean) => ReactNode
  /** The row shown while the card is closed, such as a taxon. */
  firstRow?: ReactNode
  onTitleClick?: () => void
  subTitle?: string
  timestamp: string
  title: string
}) => {
  const [open, setOpen] = useState(false)
  const formattedTime = getFormatedDateTimeString({ date: new Date(timestamp) })

  return (
    <div>
      <span className="block mb-2 mr-2 text-right text-muted-foreground body-overline-small normal-case">
        {formattedTime}
      </span>
      <IdentificationCard
        avatar={
          <BasicTooltip content={avatarTooltip}>
            <span className="flex items-center justify-center">{avatar}</span>
          </BasicTooltip>
        }
        collapsible
        collapsibleTriggerTooltip={getExpandTooltip(open)}
        onOpenChange={setOpen}
        onTitleClick={onTitleClick}
        open={open}
        subTitle={subTitle}
        title={title}
      >
        {firstRow}
        <Collapsible.Root open={open} onOpenChange={setOpen}>
          <Collapsible.Content>{children(open)}</Collapsible.Content>
        </Collapsible.Root>
      </IdentificationCard>
    </div>
  )
}

/** A taxon row without a score or agree actions, for entries that have no prediction to agree with. */
export const TaxonRow = ({ taxon }: { taxon: Taxon }) => (
  <PredictionRow taxon={taxon} />
)

const PredictionRow = ({
  applied,
  children,
  score,
  taxon,
}: {
  applied?: boolean
  children?: ReactNode
  /** Left out for a taxon that did not come from a classifier. */
  score?: number
  taxon: Taxon
}) => {
  const { projectId } = useParams()

  return (
    <IdentificationDetails applied={applied} className="border-border border-t">
      <div className="w-full flex flex-col items-end gap-4">
        <div className="w-full flex items-center gap-4">
          {score !== undefined ? (
            <BasicTooltip
              content={translate(STRING.MACHINE_PREDICTION_SCORE, {
                score: `${score}`,
              })}
            >
              <div className="px-1">
                <IdentificationScore confidenceScore={score} />
              </div>
            </BasicTooltip>
          ) : null}
          <Link
            to={getAppRoute({
              to: APP_ROUTES.TAXON_DETAILS({
                projectId: projectId as string,
                taxonId: taxon.id,
              }),
            })}
          >
            <TaxonDetails compact taxon={taxon} />
          </Link>
          <SessionTaxonLink taxonId={taxon.id} taxonName={taxon.name} />
        </div>
        {children}
      </div>
    </IdentificationDetails>
  )
}

const AgreeablePredictionRow = ({
  applied,
  currentUser,
  occurrence,
  predictionId,
  score,
  taxon,
}: {
  applied?: boolean
  currentUser?: UserInfo
  occurrence: Occurrence
  predictionId: string
  score: number
  taxon: Taxon
}) => (
  <PredictionRow applied={applied} score={score} taxon={taxon}>
    {occurrence.userPermissions.includes(UserPermission.Update) && (
      <Agree
        agreed={
          currentUser ? occurrence.userAgreed(currentUser.id, taxon.id) : false
        }
        agreeWith={{ predictionId }}
        applied={applied}
        occurrenceId={occurrence.id}
        taxonId={taxon.id}
      />
    )}
  </PredictionRow>
)

/** The runner-up taxa of a classification, loaded when its card is expanded. */
const MorePredictions = ({
  currentUser,
  occurrence,
  open,
  predictionId,
  showEmpty = true,
  shownTaxonId,
}: {
  currentUser?: UserInfo
  occurrence: Occurrence
  open: boolean
  predictionId: string
  showEmpty?: boolean
  /** The taxon the card already shows, left out of the list. */
  shownTaxonId: string
}) => {
  const { classification, error, isLoading } = useClassificationDetails(
    predictionId,
    open
  )
  const topN = classification?.topN.filter(
    ({ taxon }) => taxon.id !== shownTaxonId
  )

  if (isLoading) {
    return (
      <div className="flex justify-center py-6 px-4 border-border border-t text-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex justify-center py-6 px-4 border-border border-t text-center">
        <ErrorState
          compact
          error={{ message: translate(STRING.PREDICTIONS_NOT_LOADED) }}
        />
      </div>
    )
  }

  if (topN && topN.length === 0) {
    return showEmpty ? (
      <div className="py-6 px-4 border-border border-t text-center text-muted-foreground">
        <span className="body-small">
          {translate(STRING.NO_MORE_PREDICTIONS)}
        </span>
      </div>
    ) : null
  }

  return (
    <>
      {topN?.map(({ score, taxon }) => (
        <AgreeablePredictionRow
          key={taxon.id}
          applied={taxon.id === occurrence.determinationTaxon.id}
          currentUser={currentUser}
          occurrence={occurrence}
          predictionId={predictionId}
          score={score}
          taxon={taxon}
        />
      ))}
    </>
  )
}

const getExpandTooltip = (open: boolean) =>
  translate(
    open
      ? STRING.FEWER_PREDICTIONS_AND_DETAILS
      : STRING.MORE_PREDICTIONS_AND_DETAILS
  )
