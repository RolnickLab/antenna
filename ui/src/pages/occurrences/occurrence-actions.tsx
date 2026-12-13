import { Occurrence } from 'data-services/models/occurrence'
import { BasicTooltip, IdentificationScore } from 'nova-ui-kit'
import { Agree } from 'pages/occurrence-details/agree/agree'
import { IdQuickActions } from 'pages/occurrence-details/id-quick-actions/id-quick-actions'
import { SuggestIdPopover } from 'pages/occurrence-details/suggest-id/suggest-id-popover'
import { UserPermission } from 'utils/user/types'
import { useUserInfo } from 'utils/user/userInfoContext'

export const OccurrenceActions = ({
  item,
  showScore,
  showActions,
}: {
  item: Occurrence
  showActions?: boolean
  showScore?: boolean
}) => {
  const { userInfo } = useUserInfo()
  const canUpdate = item.userPermissions.includes(UserPermission.Update)
  const agreed = userInfo ? item.userAgreed(userInfo.id) : false

  return (
    <div className="flex flex-wrap items-center justify-start gap-2">
      {showScore && item.displayScore !== undefined ? (
        <BasicTooltip content={item.displayScoreTooltip}>
          <IdentificationScore
            confirmed={item.determinationVerified}
            confidenceScore={item.displayScore}
            neutral={item.displayScoreIsNeutral}
          />
        </BasicTooltip>
      ) : null}
      {showActions && canUpdate ? (
        <>
          <Agree
            agreed={agreed}
            agreeWith={{
              identificationId: item.determinationIdentificationId,
              predictionId: item.determinationPredictionId,
            }}
            applied
            compact
            occurrenceId={item.id}
            taxonId={item.determinationTaxon.id}
          />
          <SuggestIdPopover occurrenceIds={[item.id]} />
          <IdQuickActions
            occurrenceIds={[item.id]}
            occurrenceTaxa={[item.determinationTaxon]}
          />
        </>
      ) : null}
    </div>
  )
}
