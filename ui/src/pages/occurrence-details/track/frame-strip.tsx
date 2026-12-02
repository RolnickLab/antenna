import {
  BlueprintCollection,
  BlueprintItem,
} from 'components/blueprint-collection/blueprint-collection'
import {
  OccurrenceDetails,
  OccurrenceFrame,
} from 'data-services/models/occurrence-details'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from 'lucide-react'
import { Button, buttonVariants } from 'nova-ui-kit'
import { cn } from 'nova-ui-kit/utils'
import { ReactNode, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { APP_ROUTES } from 'utils/constants'
import { getAppRoute } from 'utils/getAppRoute'
import { STRING, translate } from 'utils/language'
import { FrameCaption } from './frame-caption'
import {
  FRAMES_PER_PAGE,
  getPageCount,
  getPageOf,
  getPageRange,
} from './frame-pages'

const JumpToFrame = ({
  label,
  onClick,
  to,
}: {
  label: string
  onClick?: () => void
  to?: string
}) =>
  to ? (
    <Link
      className={cn(
        buttonVariants({ size: 'small', variant: 'ghost' }),
        'px-2'
      )}
      onClick={onClick}
      to={to}
    >
      <span>{label}</span>
    </Link>
  ) : null

const PageButton = ({
  children,
  label,
  onClick,
}: {
  children: ReactNode
  label: string
  onClick?: () => void
}) => (
  <Button
    aria-label={label}
    disabled={!onClick}
    onClick={onClick}
    size="icon"
    title={label}
    variant="ghost"
  >
    {children}
  </Button>
)

/**
 * The occurrence's detections one page at a time, earliest first, each with its time,
 * the classifier's name for it and a link to its capture in the session. A link that
 * names a detection opens the page holding it, with that detection marked.
 */
export const FrameStrip = ({
  occurrence,
  onNavigate,
  projectId,
}: {
  occurrence: OccurrenceDetails
  /** Called when a link into the session is followed, so a surrounding dialog can close. */
  onNavigate?: () => void
  projectId: string
}) => {
  const { pathname, search } = useLocation()
  const [searchParams] = useSearchParams()
  const selectedId = searchParams.get('detection') ?? undefined
  const frames = occurrence.frames
  const total = frames.length
  const pageCount = getPageCount(total)
  const [page, setPage] = useState(() =>
    getPageOf(frames.findIndex((frame) => frame.id === selectedId))
  )
  const range = getPageRange(page, total)
  const pageFrames = frames.slice(
    page * FRAMES_PER_PAGE,
    (page + 1) * FRAMES_PER_PAGE
  )
  const firstFrame = frames[0]
  const lastFrame = frames[total - 1]

  const sessionRoute = occurrence.sessionId
    ? APP_ROUTES.SESSION_DETAILS({
        projectId,
        sessionId: occurrence.sessionId,
      })
    : undefined

  const sessionLink = (captureId?: string) => {
    if (!sessionRoute || !captureId) {
      return undefined
    }

    // On the session page itself, keep the other selected occurrences and only move
    // the capture.
    if (pathname === sessionRoute) {
      const params = new URLSearchParams(search)
      if (!params.getAll('occurrence').includes(occurrence.id)) {
        params.append('occurrence', occurrence.id)
      }
      params.set('capture', captureId)

      return `${sessionRoute}?${params}`
    }

    return getAppRoute({
      to: sessionRoute,
      filters: { occurrence: occurrence.id, capture: captureId },
    })
  }

  const renderFrame = (frame: OccurrenceFrame) => (
    <BlueprintItem
      caption={
        <FrameCaption
          captureUrl={frame.captureUrl}
          detectionId={frame.id}
          label={frame.frameLabel}
          timeLabel={frame.timeLabel}
        />
      }
      item={{
        ...frame,
        countLabel: '',
        to: sessionLink(frame.captureId),
      }}
      key={frame.id}
      onLinkClick={onNavigate}
      selected={frame.id === selectedId}
    />
  )

  return (
    <BlueprintCollection filmStrip showLicenseInfo={total > 0}>
      {total ? (
        <div className="flex flex-wrap items-center justify-between gap-1 pb-2">
          <span className="body-small text-muted-foreground">
            {total === 1
              ? translate(STRING.TRACK_FRAMES_ONE)
              : translate(STRING.TRACK_FRAMES_COUNT, { count: total })}
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {total === 1 ? (
              <JumpToFrame
                label={translate(STRING.TRACK_JUMP_ONLY_FRAME)}
                onClick={onNavigate}
                to={sessionLink(lastFrame?.captureId)}
              />
            ) : (
              <>
                <JumpToFrame
                  label={translate(STRING.TRACK_JUMP_FIRST_FRAME)}
                  onClick={onNavigate}
                  to={sessionLink(firstFrame?.captureId)}
                />
                <JumpToFrame
                  label={translate(STRING.TRACK_JUMP_LAST_FRAME)}
                  onClick={onNavigate}
                  to={sessionLink(lastFrame?.captureId)}
                />
              </>
            )}
          </div>
        </div>
      ) : null}
      {pageCount > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-1 pb-2">
          <span className="body-small text-muted-foreground" aria-live="polite">
            {translate(STRING.TRACK_FRAMES_RANGE, { ...range, total })}
          </span>
          <div className="flex items-center gap-1">
            <PageButton
              label={translate(STRING.TRACK_FRAMES_PAGE_FIRST)}
              onClick={page > 0 ? () => setPage(0) : undefined}
            >
              <ChevronsLeftIcon className="w-4 h-4" />
            </PageButton>
            <PageButton
              label={translate(STRING.TRACK_FRAMES_PAGE_EARLIER)}
              onClick={page > 0 ? () => setPage(page - 1) : undefined}
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </PageButton>
            <PageButton
              label={translate(STRING.TRACK_FRAMES_PAGE_LATER)}
              onClick={
                page < pageCount - 1 ? () => setPage(page + 1) : undefined
              }
            >
              <ChevronRightIcon className="w-4 h-4" />
            </PageButton>
            <PageButton
              label={translate(STRING.TRACK_FRAMES_PAGE_LAST)}
              onClick={
                page < pageCount - 1 ? () => setPage(pageCount - 1) : undefined
              }
            >
              <ChevronsRightIcon className="w-4 h-4" />
            </PageButton>
          </div>
        </div>
      ) : null}
      {pageFrames.map(renderFrame)}
    </BlueprintCollection>
  )
}
