import classNames from 'classnames'
import { Tooltip } from 'nova-ui-kit'
import {
  CSSProperties,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { getFormatedTimeString } from 'utils/date/getFormatedTimeString/getFormatedTimeString'
import { STRING, translate } from 'utils/language'
import styles from './capture.module.scss'
import { getGhostFrame } from './ghost-frame'
import {
  getLabelRect,
  LABEL_GAP,
  placeLabels,
  SELECTED_RING_OUTSET,
} from './ghost-labels'
import { Ghost, GHOST_COLOR, MAX_GHOST_BOXES, Rest, Trail } from './ghost-trail'
import { PANEL_LAYER } from './panel-layer'
import { getOffsetLabel } from './time-offset'

// A hovered frame comes forward of the other path frames and is drawn in full, which
// is how one is picked out of a stack. It stays under the live boxes all the same.
const HOVERED_GHOST_Z = MAX_GHOST_BOXES + 1
const HOVERED_GHOST_OPACITY = 1
// Labels sit above the live boxes (`.detections`, z-index 30 in capture.module.scss), so
// a neighbouring box never covers them. Only the rest badge takes the pointer; the
// gap labels let clicks through to the boxes under them.
export const LABEL_Z = 40
const REST_BADGE_Z = LABEL_Z + MAX_GHOST_BOXES + 2
// The rest badge sits under the selected box, so it starts below that box's rings.
export const REST_LABEL_OFFSET = SELECTED_RING_OUTSET + LABEL_GAP
// A far frame's box fades a long way, but its label stays readable over a busy image.
export const LABEL_MIN_OPACITY = 0.85
// On-screen stroke widths. The trail sits inside the zoom transform, so each width is
// divided by the zoom; SVG strokes, unlike CSS borders, are not rounded up to 1px.
const GHOST_STROKE = 1.5
const GHOST_DASH = [4, 3]
const LINE_STROKE = 1.5
const LINE_SHADOW_STROKE = 4
// A long rest lists this many times around the one on screen, then how many more there are.
const MAX_REST_TIMES = 24

/** How far from the capture on screen a frame was taken, as "+20 s" or "−20 s". */
const gapLabel = (ghost: Ghost) =>
  ghost.offsetSeconds === null
    ? undefined
    : translate(
        ghost.offsetSeconds < 0
          ? STRING.TRACK_GAP_BEFORE
          : STRING.TRACK_GAP_AFTER,
        { time: getOffsetLabel(ghost.offsetSeconds) }
      )

/** Which frame this is, when it was captured, and what clicking it does. */
const GhostReading = ({
  cropMissing,
  ghost,
  time,
  total,
}: {
  /** The crop was offered but could not be fetched, so only the outline is drawn. */
  cropMissing?: boolean
  ghost: Ghost
  time: string
  total: number
}) => (
  <div className="flex flex-col items-start gap-1">
    <span className="body-base font-medium">
      {translate(STRING.TRACK_POSITION_FRAME, {
        index: ghost.position,
        total,
      })}
    </span>
    <span className="body-small text-muted-foreground">
      {translate(
        ghost.isEarlier ? STRING.TRACK_GHOST_EARLIER : STRING.TRACK_GHOST_LATER,
        { time }
      )}
    </span>
    {cropMissing ? (
      <span className="body-small text-muted-foreground">
        {translate(STRING.TRACK_FRAME_NO_CROP)}
      </span>
    ) : null}
    <span className="body-small text-muted-foreground">
      {translate(STRING.TRACK_GHOST_HINT)}
    </span>
  </div>
)

/** "12 detections · 20:41–21:15", the range left out when the times are unknown. */
const restSummary = (rest: Rest) => {
  const count = rest.frames.length
  const [start, end] = [rest.frames[0], rest.frames[count - 1]].map((frame) =>
    frame.timestamp ? getFormatedTimeString({ date: frame.timestamp }) : null
  )

  if (!start || !end) {
    return translate(STRING.TRACK_REST_SUMMARY_NO_TIME, { count })
  }

  return translate(STRING.TRACK_REST_SUMMARY, {
    count,
    time:
      start === end
        ? start
        : translate(STRING.TRACK_REST_TIME_RANGE, { end, start }),
  })
}

const RestBadge = ({ rest, summary }: { rest: Rest; summary: string }) => {
  const [open, setOpen] = useState(false)
  const times = rest.frames.map((frame) => getGhostFrame(frame, false).time)
  const first = Math.max(
    0,
    Math.min(
      rest.activeIndex - MAX_REST_TIMES / 2,
      times.length - MAX_REST_TIMES
    )
  )
  const more = times.length - MAX_REST_TIMES

  return (
    <Tooltip.Provider delayDuration={0} disableHoverableContent>
      <Tooltip.Root open={open}>
        <Tooltip.Trigger asChild>
          <button
            className={classNames(styles.ghostGap, styles.restBadge)}
            onBlur={() => setOpen(false)}
            onClick={() => setOpen((current) => !current)}
            onFocus={() => setOpen(true)}
            // The tooltip's open state is owned here, so Escape has to close it here too.
            onKeyDown={(event) => event.key === 'Escape' && setOpen(false)}
            onMouseEnter={() => setOpen(true)}
            onMouseLeave={() => setOpen(false)}
            style={{
              left: `${rest.x + rest.width / 2}%`,
              top: `${rest.y + rest.height}%`,
              zIndex: REST_BADGE_Z,
              ...({
                '--label-offset': `${REST_LABEL_OFFSET}px`,
              } as CSSProperties),
            }}
            type="button"
          >
            {summary}
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            className={classNames('p-3 pointer-events-none', PANEL_LAYER)}
            collisionPadding={8}
            hideWhenDetached
            side="bottom"
          >
            <div className="flex flex-col items-start gap-2">
              <span className="body-base font-medium">
                {translate(STRING.TRACK_REST_TITLE, {
                  count: rest.frames.length,
                })}
              </span>
              <ul className="grid grid-cols-3 gap-x-4 gap-y-0.5 body-small tabular-nums text-muted-foreground">
                {times.slice(first, first + MAX_REST_TIMES).map((time, i) => {
                  const index = first + i

                  return (
                    <li
                      className={classNames({
                        'font-medium text-foreground':
                          index === rest.activeIndex,
                      })}
                      key={rest.frames[index].detectionId}
                    >
                      {index === rest.activeIndex
                        ? translate(STRING.TRACK_REST_CURRENT, { time })
                        : time}
                    </li>
                  )
                })}
              </ul>
              {more > 0 ? (
                <span className="body-small text-muted-foreground">
                  {translate(STRING.TRACK_REST_MORE, { count: more })}
                </span>
              ) : null}
              <span className="body-small text-muted-foreground">
                {translate(STRING.TRACK_REST_HINT)}
              </span>
            </div>
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  )
}

export const CaptureGhostTrail = ({
  onSelectFrame,
  showCrops,
  trail,
  zoom = 1,
}: {
  /** Steps the viewer to the frame a ghost box was measured in, keeping the selection. */
  onSelectFrame: (captureId: string) => void
  showCrops?: boolean
  trail: Trail
  /** The capture's zoom factor. Labels and strokes are divided by it to keep one on-screen size. */
  zoom?: number
}) => {
  const [hovered, setHovered] = useState<string>()
  // A crop can be offered by the API and still be missing from storage. Falling back to
  // the outline keeps the path readable; a broken image icon reads as a broken feature.
  const [missingCrops, setMissingCrops] = useState<string[]>([])

  const leave = (id: string) =>
    setHovered((current) => (current === id ? undefined : current))

  const markMissing = (id: string) =>
    setMissingCrops((ids) => (ids.includes(id) ? ids : [...ids, id]))

  const layerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ height: 0, width: 0 })

  useLayoutEffect(() => {
    const element = layerRef.current
    if (!element) {
      return
    }
    const measure = () => {
      // Layout size, not the on-screen size: the layer sits inside the zoom transform,
      // and the label estimates are in unzoomed pixels too.
      setSize({ height: element.clientHeight, width: element.clientWidth })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const restSummaryText = trail.rest ? restSummary(trail.rest) : undefined

  // Gap labels that would overlap a nearer one wait for their box to be hovered.
  const labelled = useMemo(() => {
    const candidates = [...trail.ghosts]
      .sort((a, b) => a.distance - b.distance)
      .flatMap((ghost) => {
        const text = gapLabel(ghost)

        return text
          ? [{ id: ghost.id, rect: getLabelRect(ghost, text, size, zoom) }]
          : []
      })
    const blocked =
      trail.rest && restSummaryText
        ? [
            getLabelRect(
              trail.rest,
              restSummaryText,
              size,
              zoom,
              REST_LABEL_OFFSET
            ),
          ]
        : []

    return placeLabels(candidates, blocked)
  }, [trail, restSummaryText, size, zoom])

  return (
    <>
      <div className={styles.ghostFrames} ref={layerRef}>
        {trail.rest && restSummaryText ? (
          <RestBadge rest={trail.rest} summary={restSummaryText} />
        ) : null}
        {trail.ghosts.map((ghost) => {
          const frame = getGhostFrame(ghost.frame, !!showCrops)
          const isHovered = hovered === ghost.id
          const cropMissing = missingCrops.includes(ghost.id)
          const opacity = isHovered ? HOVERED_GHOST_OPACITY : ghost.opacity
          const zIndex = isHovered ? HOVERED_GHOST_Z : ghost.zIndex
          const gap =
            labelled.has(ghost.id) || isHovered ? gapLabel(ghost) : undefined

          return (
            <Tooltip.Provider
              delayDuration={0}
              disableHoverableContent
              key={ghost.id}
            >
              <Tooltip.Root open={isHovered}>
                <Tooltip.Trigger asChild>
                  <button
                    aria-label={frame.label}
                    className={styles.ghostFrame}
                    onBlur={() => leave(ghost.id)}
                    onClick={() => onSelectFrame(frame.captureId)}
                    onFocus={() => setHovered(ghost.id)}
                    onKeyDown={(event) =>
                      event.key === 'Escape' && leave(ghost.id)
                    }
                    onMouseEnter={() => setHovered(ghost.id)}
                    onMouseLeave={() => leave(ghost.id)}
                    style={{
                      height: `${ghost.height}%`,
                      left: `${ghost.x}%`,
                      opacity,
                      top: `${ghost.y}%`,
                      width: `${ghost.width}%`,
                      zIndex,
                    }}
                    type="button"
                  >
                    {frame.cropUrl && !cropMissing ? (
                      <img
                        alt=""
                        onError={() => markMissing(ghost.id)}
                        src={frame.cropUrl}
                      />
                    ) : null}
                    {/* The button clips the outer half of the stroke, so it is drawn
                        twice as wide as the line that shows. */}
                    <svg aria-hidden className={styles.ghostStroke}>
                      <rect
                        fill="none"
                        height="100%"
                        stroke={GHOST_COLOR}
                        strokeDasharray={GHOST_DASH.map(
                          (length) => length / zoom
                        ).join(' ')}
                        strokeWidth={(GHOST_STROKE * 2) / zoom}
                        width="100%"
                      />
                    </svg>
                  </button>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content
                    className={classNames(
                      'p-3 pointer-events-none',
                      PANEL_LAYER
                    )}
                    collisionPadding={8}
                    hideWhenDetached
                    side="bottom"
                  >
                    <GhostReading
                      cropMissing={cropMissing}
                      ghost={ghost}
                      time={frame.time}
                      total={trail.total}
                    />
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
              {gap ? (
                <span
                  aria-hidden
                  className={styles.ghostGap}
                  style={{
                    left: `${ghost.x + ghost.width / 2}%`,
                    opacity: Math.max(opacity, LABEL_MIN_OPACITY),
                    top: `${ghost.y + ghost.height}%`,
                    zIndex: LABEL_Z + zIndex,
                  }}
                >
                  {gap}
                </span>
              ) : null}
            </Tooltip.Provider>
          )
        })}
      </div>
      <svg
        className={styles.ghostTrail}
        preserveAspectRatio="none"
        viewBox="0 0 100 100"
      >
        <polyline
          fill="none"
          points={trail.points}
          stroke="#000000"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeOpacity={0.4}
          strokeWidth={LINE_SHADOW_STROKE / zoom}
          vectorEffect="non-scaling-stroke"
        />
        <polyline
          fill="none"
          points={trail.points}
          stroke="#FFFFFF"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={LINE_STROKE / zoom}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </>
  )
}
