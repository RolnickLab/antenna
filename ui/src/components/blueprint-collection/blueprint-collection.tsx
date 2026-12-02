import classNames from 'classnames'
import { LicenseInfo } from 'components/license-info/license-info'
import { ReactNode, useState } from 'react'
import { STRING, translate } from 'utils/language'
import styles from './blueprint-collection.module.scss'
import { missingCropSize } from './crop-size'

export interface BlueprintItem {
  id: string
  image: { src: string; width: number; height: number }
  label: string
  timeLabel: string
  countLabel: string
  to?: string
}

export const BlueprintCollection = ({
  children,
  filmStrip,
  showLicenseInfo,
}: {
  children: ReactNode
  /** Lay the children out as a divided vertical run; pick this for lists of frames. */
  filmStrip?: boolean
  showLicenseInfo?: boolean
}) => (
  <div className={classNames(styles.blueprint)}>
    {showLicenseInfo ? (
      <div className={styles.licenseInfoContent}>
        <LicenseInfo />
      </div>
    ) : null}
    <div
      className={classNames(styles.blueprintContent, {
        [styles.filmStrip]: filmStrip,
      })}
    >
      {children}
    </div>
  </div>
)

/**
 * The frame's crop, or an empty box with the bounding box's proportions when the crop
 * was never made or no longer loads, so the frame still reads as a detection.
 */
const CropImage = ({
  image,
}: {
  image: { src?: string | null; width: number; height: number }
}) => {
  const [failed, setFailed] = useState(false)

  if (image.src && !failed) {
    return (
      <img
        src={image.src}
        alt=""
        width={image.width}
        height={image.height}
        onError={() => setFailed(true)}
      />
    )
  }

  return (
    <div
      className={styles.missingCrop}
      role="img"
      aria-label={translate(STRING.TRACK_FRAME_NO_CROP)}
      title={translate(STRING.TRACK_FRAME_NO_CROP)}
      style={missingCropSize(image.width, image.height)}
    />
  )
}

export const BlueprintItem = ({
  caption,
  item,
  selected,
}: {
  caption?: ReactNode
  /** The frame a link pointed at. */
  selected?: boolean
  item: {
    id: string
    image: { src: string; width: number; height: number }
    label: string
    timeLabel: string
    countLabel: string
  }
}) => (
  <div
    aria-current={selected || undefined}
    className={classNames(styles.blueprintItem, 'group', {
      'bg-primary-100': selected,
    })}
  >
    <div className={styles.crop}>
      <CropImage image={item.image} />
    </div>
    {/* The details take the rest of the row, so their width never follows the crop's. */}
    <div className="flex flex-col grow min-w-0 gap-1">
      {caption ?? (
        <span className="body-small text-muted-foreground">
          {item.timeLabel}
        </span>
      )}
    </div>
  </div>
)
