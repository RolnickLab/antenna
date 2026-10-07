import { BasicTooltip, IdentificationScore } from 'nova-ui-kit'
import { STRING, translate } from 'utils/language'

export const DeterminationScore = ({
  machineScoreLabel,
  score,
  scoreLabel,
  tooltip,
  verified,
}: {
  // Shown next to "Verified", so a verified row still shows the model's own score.
  machineScoreLabel?: string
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
        <IdentificationScore confirmed={verified} confidenceScore={score} />
        {verified ? (
          <span>
            {translate(STRING.VERIFIED)}
            {machineScoreLabel ? (
              <span className="text-muted-foreground">
                {` · ${machineScoreLabel}`}
              </span>
            ) : null}
          </span>
        ) : (
          <span>{scoreLabel}</span>
        )}
      </div>
    </BasicTooltip>
  )
}
