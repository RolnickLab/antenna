import { CopyLinkButton } from 'components/copy-link-button/copy-link-button'
import { DeterminationScore } from 'components/determination-score'
import { PathFrame } from 'data-services/models/occurrence-path'
import { Loader2Icon, RouteIcon, XIcon } from 'lucide-react'
import { Button } from 'nova-ui-kit'
import { ReactNode } from 'react'
import { getFormatedTimeString } from 'utils/date/getFormatedTimeString/getFormatedTimeString'
import { STRING, translate } from 'utils/language'
import { buildDetectionLink, buildOccurrenceLink } from '../hooks/session-links'

export interface ToolbarOccurrence {
  /** Detections in the occurrence, when the capture says; unknown until the path loads. */
  frameCount?: number
  id: string
  label: string
  score: number
  scoreLabel?: string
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

/**
 * The summary anchored under a selected occurrence's box: its name and score, its
 * identifiers, and a button that draws its path across the capture.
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
  const frameCount = path?.length ?? occurrence.frameCount
  const singleFrame = frameCount !== undefined && frameCount <= 1

  const subtitle = () => {
    if (!pathShown) {
      if (frameCount === undefined) {
        return undefined
      }

      return singleFrame
        ? translate(STRING.TRACK_SINGLE_FRAME_NO_PATH)
        : describeFrames(frameCount)
    }

    const times = path
      .map((frame) => frame.timestamp)
      .filter((timestamp): timestamp is Date => !!timestamp)

    if (!times.length) {
      return describeFrames(path.length)
    }

    return translate(STRING.TRACK_PATH_RANGE, {
      end: getFormatedTimeString({ date: times[times.length - 1] }),
      frames: describeFrames(path.length),
      start: getFormatedTimeString({ date: times[0] }),
    })
  }

  const actions = [
    pathShown ? (
      <Button key="hide" onClick={onHidePath} size="small" variant="ghost">
        <span>{translate(STRING.TRACK_HIDE_PATH)}</span>
      </Button>
    ) : null,
    // A single detection has no path to draw, and the subtitle says so.
    !pathShown && !singleFrame ? (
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
          <button
            className="body-base text-primary font-medium text-left"
            onClick={onOpenOccurrence}
          >
            <span>{occurrence.label}</span>
          </button>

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

        <div className="flex items-center gap-2">
          <DeterminationScore
            score={occurrence.score}
            scoreLabel={occurrence.scoreLabel}
            verified={occurrence.score === 1}
          />
          <span className="body-small text-muted-foreground">{subtitle()}</span>
        </div>
      </div>

      <div className="flex flex-col gap-0.5 body-small text-muted-foreground">
        {shownFrames !== undefined && path && shownFrames < path.length ? (
          <span>
            {translate(STRING.TRACK_SHOWING_PART_OF_PATH, {
              shown: shownFrames,
              total: path.length,
            })}
          </span>
        ) : null}

        {pathError && !pathShown && !isLoadingPath ? (
          <span className="text-destructive" role="alert">
            {translate(STRING.TRACK_PATH_ERROR)}
          </span>
        ) : null}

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

      {actions.length ? (
        <div className="flex flex-wrap items-center gap-1 pt-2 border-t border-border">
          {actions}
        </div>
      ) : null}
    </div>
  )
}
