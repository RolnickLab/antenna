import { CopyLinkButton } from 'components/copy-link-button/copy-link-button'
import { DeterminationScore } from 'components/determination-score'
import { SessionTaxonLink } from 'components/session-taxon-link/session-taxon-link'
import { useOccurrencePath } from 'data-services/hooks/occurrences/useOccurrencePath'
import { PathFrame } from 'data-services/models/occurrence-path'
import { Loader2Icon, RouteIcon, XIcon } from 'lucide-react'
import { Button } from 'nova-ui-kit'
import { ReactNode, useEffect, useState } from 'react'
import { getFormatedTimeString } from 'utils/date/getFormatedTimeString/getFormatedTimeString'
import { STRING, translate } from 'utils/language'
import { buildDetectionLink, buildOccurrenceLink } from '../hooks/session-links'
import { summarizePath } from './path-summary'

/**
 * How long the panel stays open before it asks for the occurrence's detections, so
 * that sweeping the pointer across a busy capture does not request every occurrence.
 */
const SUMMARY_DELAY_MS = 250

export interface ToolbarOccurrence {
  id: string
  label: string
  score: number
  scoreLabel?: string
  taxonId?: string
}

const describeFrames = (count: number) =>
  count === 1
    ? translate(STRING.TRACK_FRAMES_ONE)
    : translate(STRING.TRACK_FRAMES_COUNT, { count })

/** One labelled identifier, with the value set apart so it can be read off quickly. */
const IdRow = ({
  children,
  label,
  value,
}: {
  children?: ReactNode
  label: string
  value: string
}) => (
  <div className="flex items-center gap-1.5 min-h-6">
    <span>{label}</span>
    <span className="tabular-nums text-foreground">{value}</span>
    {children}
  </div>
)

/** When the occurrence was seen and in how many detections, as one line. */
const describeSummary = (frames: PathFrame[]) => {
  const { count, end, start } = summarizePath(frames)
  const framesLabel = describeFrames(count)

  if (!start || !end) {
    return framesLabel
  }

  const startLabel = getFormatedTimeString({ date: start })
  const endLabel = getFormatedTimeString({ date: end })

  return startLabel === endLabel
    ? translate(STRING.TRACK_PATH_TIME, {
        frames: framesLabel,
        time: startLabel,
      })
    : translate(STRING.TRACK_PATH_RANGE, {
        end: endLabel,
        frames: framesLabel,
        start: startLabel,
      })
}

/**
 * The summary anchored under a selected occurrence's box: its name and score, its
 * identifiers, when it was seen and in how many detections, and a button that draws
 * its path across the capture when it has more than one detection.
 */
export const OccurrenceToolbar = ({
  captureId,
  detectionId,
  isLoadingPath,
  occurrence,
  onDismiss,
  onHidePath,
  onOpenOccurrence,
  onShowPath,
  path,
  pathError,
  shownFrames,
}: {
  /** The capture being viewed, which the copied links open on. */
  captureId?: string
  /** The detection this panel is anchored to, on the capture being viewed. */
  detectionId?: string
  isLoadingPath?: boolean
  occurrence: ToolbarOccurrence
  /** Put the panel away while keeping the occurrence selected; Escape does the same. */
  onDismiss?: () => void
  onHidePath: () => void
  onOpenOccurrence: () => void
  onShowPath: () => void
  path?: PathFrame[]
  /** The last request for this occurrence's path failed; the show button retries. */
  pathError?: boolean
  /** Ghost boxes actually drawn, which the trail caps below the path's length. */
  shownFrames?: number
}) => {
  const pathShown = !!path?.length

  // The capture names the occurrence of each box but not its other detections, so the
  // panel asks for them itself. The path hook keeps the answer, which a later "show
  // path" then draws without another request.
  const [summaryWanted, setSummaryWanted] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSummaryWanted(true), SUMMARY_DELAY_MS)

    return () => clearTimeout(timer)
  }, [])
  const { path: summaryPath, error: summaryError } = useOccurrencePath(
    occurrence.id,
    summaryWanted
  )
  const frames = path ?? summaryPath
  const failed = !frames && !isLoadingPath && (!!pathError || !!summaryError)

  // Without a count the button is offered only after a failed request, which it retries.
  const canShowPath = !pathShown && (frames ? frames.length > 1 : failed)

  const actions = [
    pathShown ? (
      <Button key="hide" onClick={onHidePath} size="small" variant="ghost">
        <span>{translate(STRING.TRACK_HIDE_PATH)}</span>
      </Button>
    ) : null,
    canShowPath ? (
      <Button
        disabled={isLoadingPath}
        key="show"
        onClick={onShowPath}
        size="small"
        variant="ghost"
      >
        {isLoadingPath ? (
          <Loader2Icon className="w-4 h-4 animate-spin" />
        ) : (
          <RouteIcon className="w-4 h-4" />
        )}
        <span>
          {isLoadingPath
            ? translate(STRING.TRACK_LOADING_PATH)
            : translate(STRING.TRACK_SHOW_PATH)}
        </span>
      </Button>
    ) : null,
  ].filter(Boolean)

  return (
    <div className="flex flex-col items-stretch gap-3 min-w-56 max-w-80">
      <div className="flex flex-col items-start gap-2">
        <div className="flex items-start justify-between gap-2 w-full">
          <div className="flex items-start gap-1 min-w-0">
            <button
              className="body-base text-primary font-medium text-left"
              onClick={onOpenOccurrence}
            >
              <span>{occurrence.label}</span>
            </button>
            <SessionTaxonLink
              taxonId={occurrence.taxonId}
              taxonName={occurrence.label}
            />
          </div>

          {onDismiss ? (
            <Button
              aria-label={translate(STRING.TRACK_HIDE_PANEL)}
              className="shrink-0 -mt-1 -mr-2"
              onClick={onDismiss}
              size="icon"
              variant="ghost"
            >
              <XIcon className="w-4 h-4" />
            </Button>
          ) : null}
        </div>

        <DeterminationScore
          score={occurrence.score}
          scoreLabel={occurrence.scoreLabel}
          verified={occurrence.score === 1}
        />
      </div>

      <div className="flex flex-col gap-0.5 body-small text-muted-foreground">
        <IdRow
          label={translate(STRING.FIELD_LABEL_OCCURRENCE_NUMBER)}
          value={occurrence.id}
        >
          <CopyLinkButton
            value={buildOccurrenceLink(window.location.href, {
              captureId,
              occurrenceId: occurrence.id,
            })}
          />
        </IdRow>

        {detectionId ? (
          <IdRow
            label={translate(STRING.FIELD_LABEL_DETECTION_ID)}
            value={detectionId}
          >
            <CopyLinkButton
              value={buildDetectionLink(window.location.href, {
                captureId,
                detectionId,
                occurrenceId: occurrence.id,
              })}
            />
          </IdRow>
        ) : null}
      </div>

      <div className="flex flex-col gap-1 pt-2 border-t border-border body-small text-muted-foreground">
        {frames ? (
          <span>{describeSummary(frames)}</span>
        ) : failed ? (
          <span className="text-destructive" role="alert">
            {translate(STRING.TRACK_PATH_ERROR)}
          </span>
        ) : (
          <Loader2Icon
            aria-label={translate(STRING.LOADING_DATA)}
            className="w-4 h-4 animate-spin"
          />
        )}

        {shownFrames !== undefined && path && shownFrames < path.length ? (
          <span>
            {translate(STRING.TRACK_SHOWING_PART_OF_PATH, {
              shown: shownFrames,
              total: path.length,
            })}
          </span>
        ) : null}

        {actions.length ? (
          <div className="flex flex-wrap items-center gap-1">{actions}</div>
        ) : null}
      </div>
    </div>
  )
}
