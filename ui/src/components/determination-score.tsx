import { BasicTooltip, IdentificationScore } from 'nova-ui-kit'
import { STRING, translate } from 'utils/language'

export const DeterminationScore = ({
  neutral,
  score,
  scoreLabel,
  tooltip,
  verified,
}: {
  neutral?: boolean
  score?: number
  scoreLabel?: string
  tooltip?: string
  verified?: boolean
}) => {
  if (score === undefined || scoreLabel === undefined) {
    return <span>{translate(STRING.VALUE_NOT_AVAILABLE)}</span>
  }

  return (
    <BasicTooltip content={tooltip}>
      <div className="flex items-center gap-3">
        <IdentificationScore
          confirmed={verified}
          confidenceScore={score}
          neutral={neutral}
        />
        <span>{verified ? translate(STRING.VERIFIED) : scoreLabel}</span>
      </div>
    </BasicTooltip>
  )
}
