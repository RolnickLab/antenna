import { getFormatedTimeString } from 'utils/date/getFormatedTimeString/getFormatedTimeString'
import { STRING, translate } from 'utils/language'
import { getUserLabel } from 'utils/user/getUserLabel'
import { UserPermission } from 'utils/user/types'
import { Algorithm } from './algorithm'
import { Occurrence, ServerOccurrence } from './occurrence'
import { ServerTaxon, Taxon } from './taxa'

export type ServerOccurrenceDetails = ServerOccurrence & any // TODO: Update this type

export interface Identification {
  applied?: boolean
  id: string
  overridden?: boolean
  taxon: Taxon
  comment?: string
  algorithm?: Algorithm
  score?: number
  terminal?: boolean
  userPermissions: UserPermission[]
  createdAt: string
}

export interface HumanIdentification extends Identification {
  comment: string
  user: {
    id?: string
    name: string
    image?: string
  }
}

export interface MachinePrediction extends Identification {
  algorithm: Algorithm
  score: number
  terminal: boolean
}

interface ServerFrameClassification {
  created_at?: string
  score?: number | null
  taxon?: ServerTaxon | null
  terminal?: boolean | null
}

/** One detection as the occurrence detail serves it, with the fields a frame reads. */
interface ServerFrameDetection {
  bbox: number[] | null
  capture: {
    id: number
    height: number | null
    url?: string | null
    width: number | null
  } | null
  classifications: ServerFrameClassification[] | null
  height: number | null
  id: number
  timestamp: string | null
  url: string | null
  width: number | null
}

/** The machine's own label for one frame; it stays with the detection through a merge. */
export interface FrameLabel {
  score?: number
  taxon?: Taxon
}

/** One detection of an occurrence, as a frame of the detection strip. */
export interface OccurrenceFrame {
  captureId?: string
  /** The full capture the crop was cut from, when its image is stored. */
  captureUrl?: string
  /** Position in the occurrence, earliest first, counted from 0. */
  frameIndex: number
  frameLabel: FrameLabel
  id: string
  image: { src: string; width: number; height: number }
  label: string
  timeLabel: string
}

const createdAtTime = (classification: ServerFrameClassification) =>
  classification.created_at ? new Date(classification.created_at).getTime() : 0

/** Terminal classifications outrank intermediate ones such as a moth filter; then score, then recency. */
export const getFrameClassification = <T extends ServerFrameClassification>(
  classifications: T[] | null | undefined
): T | undefined => {
  const named = (classifications ?? []).filter((c) => !!c.taxon)
  const terminal = named.filter((c) => c.terminal === true)

  return (terminal.length ? terminal : named).reduce<T | undefined>(
    (best, c) => {
      if (!best) {
        return c
      }
      const score = c.score ?? -1
      const bestScore = best.score ?? -1
      if (score !== bestScore) {
        return score > bestScore ? c : best
      }
      return createdAtTime(c) > createdAtTime(best) ? c : best
    },
    undefined
  )
}

/** Width and height of a `[x1, y1, x2, y2]` box, 0 when the box is malformed. */
const bboxSize = (bbox?: number[] | null): [number, number] =>
  bbox?.length === 4
    ? [Math.max(bbox[2] - bbox[0], 0), Math.max(bbox[3] - bbox[1], 0)]
    : [0, 0]

const frameTime = (detection: ServerFrameDetection) =>
  detection.timestamp
    ? new Date(detection.timestamp).getTime()
    : Number.MAX_SAFE_INTEGER

/** An occurrence's detections as frames, earliest first; undated ones go last. */
export const convertFrames = (
  detections: ServerFrameDetection[]
): OccurrenceFrame[] =>
  [...detections]
    .sort((d1, d2) => frameTime(d1) - frameTime(d2) || d1.id - d2.id)
    .map((detection, frameIndex) => {
      const classification = getFrameClassification(detection.classifications)
      const frameLabel: FrameLabel = classification?.taxon
        ? {
            score: classification.score ?? undefined,
            taxon: new Taxon(classification.taxon),
          }
        : {}
      const [boxWidth, boxHeight] = bboxSize(detection.bbox)

      return {
        captureId: detection.capture ? `${detection.capture.id}` : undefined,
        captureUrl: detection.capture?.url || undefined,
        frameIndex,
        frameLabel,
        id: `${detection.id}`,
        // The bounding box gives the crop's proportions when the crop itself is missing.
        image: {
          src: detection.url ?? '',
          width: detection.width ?? boxWidth,
          height: detection.height ?? boxHeight,
        },
        label: frameLabel.taxon
          ? `${frameLabel.taxon.name} (${
              frameLabel.score?.toFixed(2) ??
              translate(STRING.VALUE_NOT_AVAILABLE)
            })`
          : translate(STRING.TRACK_FRAME_NO_CLASSIFICATION),
        timeLabel: detection.timestamp
          ? getFormatedTimeString({
              date: new Date(detection.timestamp),
              options: { second: true },
            })
          : '',
      }
    })

export class OccurrenceDetails extends Occurrence {
  private readonly _detections: string[] = []
  private readonly _frames: OccurrenceFrame[]
  private readonly _humanIdentifications: HumanIdentification[]
  private readonly _machinePredictions: MachinePrediction[]

  public constructor(occurrence: ServerOccurrenceDetails) {
    super(occurrence)

    this._detections = this._occurrence.detections.map((d: any) => `${d.id}`)
    this._frames = convertFrames(this._occurrence.detections ?? [])

    const sortByDate = (i1: any, i2: any) => {
      const date1 = new Date(i1.created_at)
      const date2 = new Date(i2.created_at)

      return date2.getTime() - date1.getTime()
    }

    this._humanIdentifications = this._occurrence.identifications
      .sort(sortByDate)
      .map((i: any) => {
        const taxon = new Taxon(i.taxon)
        const overridden = i.withdrawn
        const applied = taxon.id === this.determinationTaxon.id

        const identification: HumanIdentification = {
          id: `${i.id}`,
          applied,
          overridden,
          taxon,
          user: i.user
            ? {
                id: `${i.user.id}`,
                name: getUserLabel(i.user),
                image: i.user.image,
              }
            : { name: getUserLabel(null) },
          comment: i.comment,
          userPermissions: i.user_permissions,
          createdAt: i.created_at,
        }

        return identification
      })

    this._machinePredictions = this._occurrence.predictions
      .sort(sortByDate)
      .map((p: any) => {
        const taxon = new Taxon(p.taxon)
        const overridden = taxon.id !== this.determinationTaxon.id
        const applied = taxon.id === this.determinationTaxon.id

        const prediction: MachinePrediction = {
          id: `${p.id}`,
          applied,
          overridden,
          taxon,
          score: p.score,
          terminal: p.terminal,
          algorithm: p.algorithm,
          userPermissions: p.user_permissions,
          createdAt: p.created_at,
        }

        return prediction
      })
  }

  get endpointURL(): string {
    return this._occurrence.details
  }

  get embeddingAlgorithms(): { id: number; name: string }[] {
    return this._occurrence.embedding_algorithms ?? []
  }

  get detections(): string[] {
    return this._detections
  }

  /** Every detection of the occurrence, earliest first. */
  get frames(): OccurrenceFrame[] {
    return this._frames
  }

  get humanIdentifications(): HumanIdentification[] {
    return this._humanIdentifications
  }

  get machinePredictions(): MachinePrediction[] {
    return this._machinePredictions
  }

  get rawData(): string {
    return JSON.stringify(this._occurrence, null, 4)
  }

  getDetectionInfo(id: string) {
    const detection = this._occurrence.detections.find(
      (d: any) => `${d.id}` === id
    )

    const classification = detection?.classifications?.[0]
    let label = 'No classification'

    if (classification) {
      label = `${classification.taxon.name} (${classification.score.toFixed(
        2
      )})`
    }

    return {
      id,
      captureId:
        detection.capture?.id !== undefined
          ? `${detection.capture.id}`
          : undefined,
      image: {
        src: detection.url,
        width: detection.width,
        height: detection.height,
      },
      label: label,
      timeLabel: getFormatedTimeString({
        date: new Date(detection.timestamp),
        options: { second: true },
      }),
    }
  }
}
