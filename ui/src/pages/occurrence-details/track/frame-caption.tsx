import { useSessionTaxonRoute } from 'components/session-taxon-link/session-taxon-link'
import { isGenusOrBelow } from 'components/taxon-details/utils'
import { FrameLabel } from 'data-services/models/occurrence-details'
import { Taxon } from 'data-services/models/taxa'
import { BanIcon, ImageIcon } from 'lucide-react'
import { cn } from 'nova-ui-kit/utils'
import { Link } from 'react-router-dom'
import { STRING, translate } from 'utils/language'

/**
 * The classifier's name for one frame. Inside a session it links to the occurrences of
 * that taxon in the same session.
 */
export const FrameTaxonName = ({ taxon }: { taxon?: Taxon }) => {
  const name = taxon?.name ?? translate(STRING.TRACK_FRAME_NO_CLASSIFICATION)
  const to = useSessionTaxonRoute(taxon?.id)
  const className = cn(
    'break-words',
    taxon ? 'text-foreground' : 'text-muted-foreground',
    { italic: !!taxon && isGenusOrBelow(taxon) }
  )

  if (taxon && to) {
    return (
      <Link
        className={cn(className, 'text-primary-500 hover:underline')}
        title={translate(STRING.TAXON_IN_SESSION, { name })}
        to={to}
      >
        {name}
      </Link>
    )
  }

  return (
    <span className={className} title={name}>
      {name}
    </span>
  )
}

/**
 * Beside a frame's crop: which detection and when, then the classifier's name for it.
 * `hasVector` is undefined when the payload did not say, and only a definite no is marked.
 */
export const FrameCaption = ({
  captureUrl,
  detectionId,
  hasVector,
  label,
  timeLabel,
}: {
  /** The whole capture this frame was cropped from, opened at full size. */
  captureUrl?: string
  detectionId: string
  hasVector?: boolean
  label: FrameLabel
  timeLabel: string
}) => (
  <div className="flex flex-col gap-0.5 body-small">
    <div className="flex items-baseline justify-between gap-2 text-muted-foreground tabular-nums whitespace-nowrap">
      <div className="flex items-center gap-1">
        <span
          title={translate(STRING.TRACK_FRAME_DETECTION, { id: detectionId })}
        >
          #{detectionId}
        </span>
        {hasVector === false ? (
          <span
            className="flex items-center"
            title={translate(STRING.TRACK_FRAME_NO_VECTOR)}
          >
            <BanIcon
              aria-label={translate(STRING.TRACK_FRAME_NO_VECTOR)}
              className="w-3 h-3"
            />
          </span>
        ) : null}
      </div>
      <div className="flex items-center gap-1">
        <span>{timeLabel}</span>
        {captureUrl ? (
          <a
            aria-label={translate(STRING.TRACK_OPEN_FULL_CAPTURE)}
            className="flex items-center hover:text-foreground"
            href={captureUrl}
            rel="noreferrer"
            target="_blank"
            title={translate(STRING.TRACK_OPEN_FULL_CAPTURE)}
          >
            <ImageIcon aria-hidden className="w-3 h-3" />
          </a>
        ) : null}
      </div>
    </div>
    <span className="font-medium">
      <FrameTaxonName taxon={label.taxon} />
      {label.taxon || label.score !== undefined ? (
        <>
          {' '}
          <span className="text-foreground tabular-nums whitespace-nowrap">
            ({label.score?.toFixed(2) ?? translate(STRING.VALUE_NOT_AVAILABLE)})
          </span>
        </>
      ) : null}
    </span>
  </div>
)
