import classNames from 'classnames'
import { DeterminationScore } from 'components/determination-score'
import { useOccurrenceDetails } from 'data-services/hooks/occurrences/useOccurrenceDetails'
import { useOccurrencePath } from 'data-services/hooks/occurrences/useOccurrencePath'
import { CaptureDetection } from 'data-services/models/capture'
import { PathFrame } from 'data-services/models/occurrence-path'
import _ from 'lodash'
import { Dialog, LoadingSpinner, Popover, Tooltip } from 'nova-ui-kit'
import {
  OccurrenceDetails,
  TABS,
} from 'pages/occurrence-details/occurrence-details'
import {
  CSSProperties,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ReactZoomPanPinchRef,
  TransformComponent,
  TransformWrapper,
} from 'react-zoom-pan-pinch'
import { SCORE_THRESHOLDS } from 'utils/constants'
import { STRING, translate } from 'utils/language'
import { useActiveCaptureId } from '../hooks/useActiveCapture'
import { useActiveDetection } from '../hooks/useActiveDetection'
import { useActiveOccurrences } from '../hooks/useActiveOccurrences'
import { BoxStyle, bboxToPercentStyle } from './bbox'
import { CaptureGhostTrail } from './capture-ghost-trail'
import styles from './capture.module.scss'
import { TierSources } from './capture-tiers'
import { buildTrail } from './ghost-trail'
import { OccurrenceToolbar } from './occurrence-toolbar'
import { PANEL_LAYER } from './panel-layer'
import { SessionPathStatus } from './session-path-status'
import { getTrackNavigation } from './track-navigation'
import { useCaptureTiers } from './useCaptureTiers'

const FALLBACK_RATIO = 16 / 9

// react-zoom-pan-pinch's default maxScale; raised dynamically so large
// originals can always be inspected past 100% of their native pixels.
const DEFAULT_MAX_SCALE = 8
const MAX_OVERZOOM = 2

// Long enough for the pointer to cross the gap from a box to the panel under it.
const HOVER_CLOSE_DELAY_MS = 120

interface CaptureProps {
  captureDate?: Date
  captureId?: string
  defaultFilters: boolean
  detections: CaptureDetection[]
  /** The capture the detections were loaded for. It lags captureId while the next capture loads. */
  detectionsCaptureId?: string
  height: number | null
  showDetections?: boolean
  showPathCrops?: boolean
  sources?: TierSources
  transformRef: React.RefObject<ReactZoomPanPinchRef>
  width: number | null
}

export const Capture = ({
  captureDate,
  captureId,
  defaultFilters,
  detections,
  detectionsCaptureId,
  height,
  showDetections,
  showPathCrops,
  sources,
  transformRef,
  width,
}: CaptureProps) => {
  const { activeOccurrences, setActiveOccurrences } = useActiveOccurrences()
  const { setActiveCaptureId } = useActiveCaptureId()
  const { activeDetectionId } = useActiveDetection()
  // A link can point at a detection rather than an occurrence, because a detection's id
  // stays the same when the occurrence it belongs to changes. Following one selects the
  // occurrence that holds that detection now.
  const linkedOccurrenceId = activeDetectionId
    ? detections.find((detection) => detection.id === activeDetectionId)
        ?.occurrenceId
    : undefined

  // Applied once per linked detection, so the user can still deselect it afterwards.
  const appliedLinkRef = useRef<string>()

  useEffect(() => {
    if (!linkedOccurrenceId || appliedLinkRef.current === activeDetectionId) {
      return
    }

    appliedLinkRef.current = activeDetectionId
    if (!activeOccurrences.includes(linkedOccurrenceId)) {
      setActiveOccurrences([...activeOccurrences, linkedOccurrenceId])
    }
  }, [
    activeDetectionId,
    linkedOccurrenceId,
    activeOccurrences,
    setActiveOccurrences,
  ])

  // A link whose detection is not on the capture it opened says so, rather than
  // silently selecting nothing. Only the first capture the link opened is checked: the
  // detection is expected to be missing from the captures the user steps to afterwards.
  const detectionsLoaded = !!captureId && detectionsCaptureId === captureId
  const [linkCheck, setLinkCheck] = useState<{
    captureId: string
    detectionId: string
  }>()

  useEffect(() => {
    if (
      captureId &&
      activeDetectionId &&
      detectionsLoaded &&
      linkCheck?.detectionId !== activeDetectionId
    ) {
      setLinkCheck({ captureId, detectionId: activeDetectionId })
    }
  }, [activeDetectionId, captureId, detectionsLoaded, linkCheck])

  const linkMissing =
    detectionsLoaded &&
    linkCheck?.detectionId === activeDetectionId &&
    linkCheck?.captureId === captureId &&
    !detections.some((detection) => detection.id === activeDetectionId)

  // Which occurrence the operator asked to see the path of. Kept while that
  // occurrence stays selected, so stepping between captures redraws the same path.
  const [pathOccurrenceId, setPathOccurrenceId] = useState<string>()
  const shownPathId =
    pathOccurrenceId && activeOccurrences.includes(pathOccurrenceId)
      ? pathOccurrenceId
      : undefined
  const {
    path,
    isLoading: pathLoading,
    isFetching: pathFetching,
    error: pathError,
    refetch: refetchPath,
  } = useOccurrencePath(shownPathId, !!shownPathId)
  const isLoadingPath = pathLoading || pathFetching
  const frameNavigation = useMemo(
    () =>
      path?.length
        ? getTrackNavigation({ captureDate, captureId, path })
        : undefined,
    [path, captureDate, captureId]
  )

  const trail = useMemo(
    () => (path?.length ? buildTrail(path, captureId, captureDate) : undefined),
    [path, captureId, captureDate]
  )
  const wrapperRef = useRef<HTMLDivElement>(null)
  const [naturalSize, setNaturalSize] = useState<{
    width: number
    height: number
  }>()
  const [isLoading, setIsLoading] = useState<boolean>()
  const [renderOverlay, setRenderOverlay] = useState<boolean>()
  const [containerWidth, setContainerWidth] = useState(0)
  const [scale, setScale] = useState(1)

  const {
    displayed,
    incoming,
    incomingLoaded,
    updateDemand,
    onIncomingLoad,
    onIncomingError,
  } = useCaptureTiers({ sources, captureWidth: width, captureHeight: height })

  const dpr = window.devicePixelRatio || 1

  // The container width drives both the tier demand and the zoom readout.
  useLayoutEffect(() => {
    const element = wrapperRef.current
    if (!element) {
      return
    }
    const measure = () =>
      setContainerWidth(element.getBoundingClientRect().width)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const demand = containerWidth * dpr * scale

  useEffect(() => {
    if (containerWidth) {
      updateDemand(demand)
    }
  }, [containerWidth, demand, updateDemand])

  useEffect(() => {
    // Show the spinner whenever the active capture changes; the previous
    // image stays visible underneath until the new tier loads.
    setIsLoading(true)
    setNaturalSize(undefined)
  }, [sources?.original])

  useLayoutEffect(() => {
    // Ugly hack to make overlay correct on first render
    setRenderOverlay(true)
  }, [])

  const boxStyles = useMemo(
    () =>
      detections.reduce((result: { [key: string]: BoxStyle }, detection) => {
        const style = bboxToPercentStyle(detection.bbox, width, height)

        if (style) {
          result[detection.id] = style
        }

        return result
      }, {}),
    [width, height, detections]
  )

  const ratio = useMemo(() => {
    // Stored dimensions first: they match the detection box space and stay
    // constant across tiers, so the layout never shifts on a tier swap.
    if (width && height) {
      return width / height
    }

    if (naturalSize) {
      return naturalSize.width / naturalSize.height
    }

    return FALLBACK_RATIO
  }, [width, height, naturalSize])

  const maxScale = useMemo(() => {
    if (width && containerWidth) {
      const fullResolutionScale = width / (containerWidth * dpr)
      return Math.max(DEFAULT_MAX_SCALE, fullResolutionScale * MAX_OVERZOOM)
    }

    return DEFAULT_MAX_SCALE
  }, [width, containerWidth, dpr])

  // Zoom level relative to the original image's pixels: 100% = one image
  // pixel per device pixel.
  const zoomPercent = useMemo(() => {
    if (!width || !containerWidth) {
      return null
    }

    return Math.round(((containerWidth * dpr * scale) / width) * 100)
  }, [width, containerWidth, dpr, scale])

  return (
    <div
      className="relative w-full"
      ref={wrapperRef}
      style={{ aspectRatio: ratio }}
    >
      <TransformWrapper
        maxScale={maxScale}
        onTransform={(ref, state) => {
          setScale(state.scale)
          // The box panels live in a portal and reposition on scroll, not on transforms.
          ref.instance.wrapperComponent?.dispatchEvent(new Event('scroll'))
        }}
        ref={transformRef}
      >
        <TransformComponent
          contentClass="!w-full !h-full"
          wrapperClass="!w-full !h-full"
        >
          <img
            alt=""
            className="w-full h-full"
            src={displayed?.src}
            onLoad={(event) => {
              const image = event.currentTarget
              if (image.naturalWidth && image.naturalHeight) {
                setNaturalSize({
                  width: image.naturalWidth,
                  height: image.naturalHeight,
                })
              }
              setIsLoading(false)
            }}
            onError={() => {
              setNaturalSize(undefined)
              setIsLoading(false)
            }}
          />
          {incoming ? (
            <img
              alt=""
              key={incoming.src}
              className={classNames(
                'absolute inset-0 w-full h-full transition-opacity duration-300',
                incomingLoaded ? 'opacity-100' : 'opacity-0'
              )}
              src={incoming.src}
              onLoad={(event) => onIncomingLoad(event.currentTarget)}
              onError={onIncomingError}
            />
          ) : null}
          <div
            className={classNames(styles.details, {
              [styles.showOverlay]: showDetections && detections.length,
            })}
            // Box outlines and path labels divide their sizes by the zoom, so they keep
            // one on-screen size instead of growing over the image.
            style={{ '--inverse-zoom': 1 / scale } as CSSProperties}
          >
            {renderOverlay ? <CaptureOverlay boxStyles={boxStyles} /> : null}
            {trail ? (
              <CaptureGhostTrail
                onSelectFrame={setActiveCaptureId}
                showCrops={showPathCrops}
                trail={trail}
                zoom={scale}
              />
            ) : null}
            <CaptureDetections
              boxStyles={boxStyles}
              defaultFilters={defaultFilters}
              detections={detections}
              isLoadingPath={isLoadingPath}
              onHidePath={() => setPathOccurrenceId(undefined)}
              onShowPath={(occurrenceId) =>
                occurrenceId === shownPathId
                  ? refetchPath()
                  : setPathOccurrenceId(occurrenceId)
              }
              path={path}
              pathError={!!pathError}
              pathOccurrenceId={shownPathId}
              shownFrames={trail?.shownCount}
              showDetections={showDetections}
            />
          </div>
        </TransformComponent>
      </TransformWrapper>
      {shownPathId ? (
        <SessionPathStatus
          error={!!pathError}
          isLoading={isLoadingPath}
          navigation={frameNavigation}
          occurrenceId={shownPathId}
          onDismiss={() => setPathOccurrenceId(undefined)}
          onSelectCapture={setActiveCaptureId}
        />
      ) : null}
      {linkMissing ? (
        <span
          className="absolute top-2 right-2 px-2.5 py-1 rounded-full bg-neutral-900/70 text-generic-white text-xs pointer-events-none select-none"
          role="status"
        >
          {translate(STRING.LINK_DETECTION_MISSING, {
            id: activeDetectionId as string,
          })}
        </span>
      ) : null}
      {zoomPercent !== null ? (
        <span className="absolute bottom-2 left-2 px-2.5 py-1 rounded-full bg-neutral-900/70 text-generic-white text-xs tabular-nums pointer-events-none select-none">
          {zoomPercent}%
        </span>
      ) : null}
      {incoming && !incomingLoaded ? (
        <span
          className="absolute bottom-2 right-2 flex items-center gap-2 px-2.5 py-1 rounded-full bg-neutral-900/70 text-generic-white text-xs pointer-events-none select-none"
          role="status"
        >
          <LoadingSpinner size={12} />
          <span>{translate(STRING.LOADING_HIGHER_RESOLUTION)}...</span>
        </span>
      ) : null}
      {isLoading ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <LoadingSpinner />
        </div>
      ) : null}
    </div>
  )
}

const CaptureOverlay = ({
  boxStyles,
}: {
  boxStyles: { [key: number]: BoxStyle }
}) => (
  <svg className={styles.overlay}>
    <defs>
      <mask id="holes">
        <rect width="100%" height="100%" fill="white" />
        {Object.entries(boxStyles).map(([id, style]) => (
          <rect
            key={id}
            x={style.left}
            y={style.top}
            width={style.width}
            height={style.height}
            fill="black"
          />
        ))}
      </mask>
    </defs>
    <rect
      fill="black"
      fillOpacity={0.2}
      width="100%"
      height="100%"
      mask="url(#holes)"
    />
  </svg>
)

/** What a screen reader hears on a detection box. */
const getBoxLabel = (detection: CaptureDetection) =>
  detection.occurrenceId
    ? translate(
        detection.score === 1
          ? STRING.TRACK_BOX_LABEL_VERIFIED
          : STRING.TRACK_BOX_LABEL,
        { name: detection.label, score: detection.scoreLabel as string }
      )
    : translate(STRING.TRACK_FRAME_DETECTION, { id: detection.id })

export const CaptureDetections = ({
  boxStyles,
  defaultFilters,
  detections,
  isLoadingPath,
  onHidePath,
  onShowPath,
  path,
  pathError,
  pathOccurrenceId,
  showDetections,
  shownFrames,
}: {
  boxStyles: { [key: number]: BoxStyle }
  defaultFilters: boolean
  detections: CaptureDetection[]
  isLoadingPath?: boolean
  onHidePath: () => void
  onShowPath: (occurrenceId: string) => void
  path?: PathFrame[]
  pathError?: boolean
  pathOccurrenceId?: string
  showDetections?: boolean
  shownFrames?: number
}) => {
  const [activeOccurrence, setActiveOccurrence] = useState<string>()
  // Selected occurrences whose panel was closed with Escape; they stay selected.
  const [dismissedToolbars, setDismissedToolbars] = useState<string[]>([])
  const [hoveredBox, setHoveredBox] = useState<string>()
  const hoverTimeout = useRef<number>()
  const { activeOccurrences, setActiveOccurrences } = useActiveOccurrences()

  useEffect(() => () => window.clearTimeout(hoverTimeout.current), [])

  const hoverBox = (detectionId: string) => {
    window.clearTimeout(hoverTimeout.current)
    setHoveredBox(detectionId)
  }

  const unhoverBox = (detectionId: string) => {
    window.clearTimeout(hoverTimeout.current)
    hoverTimeout.current = window.setTimeout(
      () => setHoveredBox((box) => (box === detectionId ? undefined : box)),
      HOVER_CLOSE_DELAY_MS
    )
  }

  /** How a box is drawn, and whether the panel anchored to it is on screen. */
  const describeBox = (detection: CaptureDetection) => {
    const isActive = detection.occurrenceId
      ? activeOccurrences.includes(detection.occurrenceId)
      : false
    const isDismissed =
      !!detection.occurrenceId &&
      dismissedToolbars.includes(detection.occurrenceId)
    // A selected box keeps its panel; any other box borrows it while hovered.
    const hasPanel = !!detection.occurrenceId && (showDetections || isActive)

    return {
      isActive,
      isDismissed,
      panelOpen:
        hasPanel && (isActive ? !isDismissed : hoveredBox === detection.id),
    }
  }

  const setDismissed = (occurrenceId: string, dismissed: boolean) =>
    setDismissedToolbars((ids) => [
      ...ids.filter((id) => id !== occurrenceId),
      ...(dismissed ? [occurrenceId] : []),
    ])

  /**
   * Put a panel away. A selected occurrence stays selected with its panel hidden; a
   * panel borrowed by a hover closes until the pointer comes back.
   */
  const closePanel = (detection: CaptureDetection, isActive: boolean) => {
    if (isActive) {
      setDismissed(detection.occurrenceId as string, true)
    } else {
      window.clearTimeout(hoverTimeout.current)
      setHoveredBox(undefined)
    }
  }

  const toggleActiveState = (occurrenceId: string) => {
    const isActive = activeOccurrences.includes(occurrenceId)
    setDismissed(occurrenceId, false)

    if (isActive) {
      setActiveOccurrences(
        activeOccurrences.filter((occurrence) => occurrence !== occurrenceId)
      )
    } else {
      setActiveOccurrences([...activeOccurrences, occurrenceId])
    }
  }

  // A path is only fetched for a selected occurrence, so asking for one from a
  // hovered box selects it first.
  const showPath = (occurrenceId: string) => {
    if (!activeOccurrences.includes(occurrenceId)) {
      setActiveOccurrences([...activeOccurrences, occurrenceId])
    }
    onShowPath(occurrenceId)
  }

  return (
    <>
      <div className={styles.detections}>
        {Object.entries(boxStyles).map(([id, style]) => {
          const detection = detections.find((d) => d.id === id)

          if (!detection) {
            return null
          }

          const { isActive, isDismissed, panelOpen } = describeBox(detection)

          if (!showDetections && !isActive) {
            return null
          }

          const isClickable = !!detection.occurrenceId
          const box = (
            <button
              aria-label={getBoxLabel(detection)}
              aria-pressed={detection.occurrenceId ? isActive : undefined}
              className={classNames(styles.detection, {
                [styles.active]: isActive,
                [styles.filtered]:
                  defaultFilters && !detection.occurrenceMeetsCriteria,
                [styles.alert]: detection.score < SCORE_THRESHOLDS.ALERT,
                [styles.warning]: detection.score < SCORE_THRESHOLDS.WARNING,
                [styles.clickable]: isClickable,
              })}
              onClick={() => {
                if (isActive && isDismissed) {
                  setDismissed(detection.occurrenceId as string, false)
                } else if (detection.occurrenceId) {
                  toggleActiveState(detection.occurrenceId)
                }
              }}
              onMouseEnter={() => hoverBox(detection.id)}
              onMouseLeave={() => unhoverBox(detection.id)}
              style={style}
              // A box a click does nothing to is read where it sits, not tabbed to.
              tabIndex={isClickable ? 0 : -1}
              type="button"
            />
          )

          // A detection outside any occurrence has only its own reading to show.
          if (!detection.occurrenceId) {
            return (
              <Tooltip.Provider
                delayDuration={0}
                disableHoverableContent
                key={detection.id}
              >
                <Tooltip.Root open={hoveredBox === detection.id}>
                  <Tooltip.Trigger asChild>{box}</Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content
                      className={classNames(
                        PANEL_LAYER,
                        styles.panel,
                        'pointer-events-none p-3'
                      )}
                      collisionPadding={8}
                      hideWhenDetached
                      side="bottom"
                    >
                      <div className="flex flex-col items-start gap-1">
                        <span className="body-base font-medium">
                          {detection.label}
                        </span>
                        <DeterminationScore
                          score={detection.score}
                          scoreLabel={detection.scoreLabel}
                          verified={detection.score === 1}
                        />
                      </div>
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              </Tooltip.Provider>
            )
          }

          const isPathOccurrence = pathOccurrenceId === detection.occurrenceId

          return (
            <Popover.Root key={detection.id} open={panelOpen}>
              <Popover.Trigger asChild>{box}</Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  align="center"
                  className={classNames(
                    'w-auto p-3 body-small overflow-y-auto max-h-[var(--radix-popover-content-available-height)]',
                    PANEL_LAYER,
                    styles.panel
                  )}
                  collisionPadding={8}
                  hideWhenDetached
                  // A hover panel never took focus, so closing it must not move focus
                  // to its box either: keystrokes would leave the field the user is in.
                  onCloseAutoFocus={(event) => {
                    if (!isActive) {
                      event.preventDefault()
                    }
                  }}
                  onEscapeKeyDown={() => closePanel(detection, isActive)}
                  onMouseEnter={() => hoverBox(detection.id)}
                  onMouseLeave={() => unhoverBox(detection.id)}
                  // The panel follows a selection or a hover rather than a deliberate
                  // open, so it must not pull focus off the capture.
                  onOpenAutoFocus={(event) => event.preventDefault()}
                  side="bottom"
                >
                  <OccurrenceToolbar
                    detectionId={detection.id}
                    isLoadingPath={isLoadingPath && isPathOccurrence}
                    occurrence={{
                      id: detection.occurrenceId,
                      label: detection.label,
                      score: detection.score,
                      scoreLabel: detection.scoreLabel,
                    }}
                    onDismiss={() => closePanel(detection, isActive)}
                    onHidePath={onHidePath}
                    onOpenOccurrence={() =>
                      setActiveOccurrence(detection.occurrenceId)
                    }
                    onShowPath={() =>
                      showPath(detection.occurrenceId as string)
                    }
                    path={isPathOccurrence ? path : undefined}
                    pathError={pathError && isPathOccurrence}
                    shownFrames={isPathOccurrence ? shownFrames : undefined}
                  />
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          )
        })}
        {activeOccurrence ? (
          <OccurrenceDetailsDialog
            id={activeOccurrence}
            onClose={() => setActiveOccurrence(undefined)}
          />
        ) : null}
      </div>
    </>
  )
}

const OccurrenceDetailsDialog = ({
  id,
  onClose,
}: {
  id: string
  onClose: () => void
}) => {
  const [selectedView, setSelectedView] = useState<string | undefined>(
    TABS.FIELDS
  )
  const { occurrence, isLoading, error } = useOccurrenceDetails(id)
  const detailsLabel = translate(STRING.ENTITY_DETAILS, {
    type: _.capitalize(translate(STRING.ENTITY_TYPE_OCCURRENCE)),
  })

  return (
    <Dialog.Root
      open={!!id}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <Dialog.Content
        ariaCloselabel={translate(STRING.CLOSE)}
        isLoading={isLoading}
        error={error}
      >
        <div className="sr-only">
          <Dialog.Header title={occurrence?.displayName ?? detailsLabel}>
            <Dialog.Description>{detailsLabel}</Dialog.Description>
          </Dialog.Header>
        </div>
        {occurrence ? (
          <OccurrenceDetails
            occurrence={occurrence}
            selectedTab={selectedView}
            setSelectedTab={setSelectedView}
          />
        ) : null}
      </Dialog.Content>
    </Dialog.Root>
  )
}
