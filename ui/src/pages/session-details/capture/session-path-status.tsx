import {
  AlertCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  Loader2Icon,
  RouteIcon,
  XIcon,
} from 'lucide-react'
import { ReactNode } from 'react'
import { STRING, translate } from 'utils/language'
import { TrackNavigation } from './track-navigation'

const CHIP_BUTTON =
  'p-0.5 rounded-full pointer-events-auto hover:bg-generic-white/20 disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-generic-white'

const StepButton = ({
  captureId,
  children,
  label,
  onSelectCapture,
}: {
  captureId?: string
  children: ReactNode
  label: string
  onSelectCapture: (captureId: string) => void
}) => (
  <button
    aria-label={label}
    className={CHIP_BUTTON}
    disabled={!captureId}
    onClick={() => captureId && onSelectCapture(captureId)}
    title={label}
    type="button"
  >
    {children}
  </button>
)

/** "Detection 3 of 51", or the total when the capture on screen falls between two. */
const getPositionLabel = (navigation: TrackNavigation) => {
  const { position, total } = navigation

  if (position?.kind === 'frame') {
    return translate(STRING.TRACK_POSITION_FRAME, {
      index: position.index,
      total,
    })
  }

  return translate(STRING.TRACK_POSITION_OUTSIDE, { total })
}

/**
 * Where the shown path stands, pinned to the capture's corner. The toolbar that
 * requested it closes with its box, so this is what outlives a hover. Once the path is
 * loaded it steps through the occurrence's detections, one capture at a time.
 */
export const SessionPathStatus = ({
  error,
  isLoading,
  navigation,
  occurrenceId,
  onDismiss,
  onSelectCapture,
}: {
  error?: boolean
  isLoading?: boolean
  navigation?: TrackNavigation
  occurrenceId: string
  onDismiss?: () => void
  onSelectCapture: (captureId: string) => void
}) => {
  const status = () => {
    if (isLoading) {
      return {
        Icon: Loader2Icon,
        iconClassName: 'animate-spin',
        label: translate(STRING.TRACK_PATH_STATUS_LOADING, {
          id: occurrenceId,
        }),
      }
    }
    if (error) {
      return {
        Icon: AlertCircleIcon,
        iconClassName: 'text-destructive',
        label: translate(STRING.TRACK_PATH_STATUS_ERROR, { id: occurrenceId }),
      }
    }
    return {
      Icon: RouteIcon,
      iconClassName: '',
      label: translate(STRING.TRACK_PATH_STATUS_SHOWN, { id: occurrenceId }),
    }
  }
  const { Icon, iconClassName, label } = status()
  const showSteps = !isLoading && !error && !!navigation?.total

  return (
    <span
      className="absolute top-2 left-2 flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-full bg-neutral-900/70 text-generic-white text-xs pointer-events-none select-none"
      role="status"
    >
      <Icon className={`w-3 h-3 ${iconClassName}`} />
      <span>{label}</span>
      {showSteps && navigation ? (
        <span className="flex items-center gap-0.5">
          <StepButton
            captureId={navigation.first?.captureId}
            label={translate(STRING.TRACK_JUMP_FIRST_FRAME)}
            onSelectCapture={onSelectCapture}
          >
            <ChevronsLeftIcon className="w-3 h-3" />
          </StepButton>
          <StepButton
            captureId={navigation.previous?.captureId}
            label={translate(STRING.TRACK_PREVIOUS_FRAME)}
            onSelectCapture={onSelectCapture}
          >
            <ChevronLeftIcon className="w-3 h-3" />
          </StepButton>
          <span className="px-1 tabular-nums">
            {getPositionLabel(navigation)}
          </span>
          <StepButton
            captureId={navigation.next?.captureId}
            label={translate(STRING.TRACK_NEXT_FRAME)}
            onSelectCapture={onSelectCapture}
          >
            <ChevronRightIcon className="w-3 h-3" />
          </StepButton>
          <StepButton
            captureId={navigation.last?.captureId}
            label={translate(STRING.TRACK_JUMP_LAST_FRAME)}
            onSelectCapture={onSelectCapture}
          >
            <ChevronsRightIcon className="w-3 h-3" />
          </StepButton>
        </span>
      ) : null}
      {onDismiss ? (
        <button
          aria-label={translate(STRING.TRACK_HIDE_PATH)}
          className={CHIP_BUTTON}
          onClick={onDismiss}
          title={translate(STRING.TRACK_HIDE_PATH)}
          type="button"
        >
          <XIcon className="w-3 h-3" />
        </button>
      ) : null}
    </span>
  )
}
