import { getFormatedDateString } from 'utils/date/getFormatedDateString/getFormatedDateString'
import { getFormatedTimeString } from 'utils/date/getFormatedTimeString/getFormatedTimeString'
import { STRING, translate } from 'utils/language'
import { getUserLabel } from 'utils/user/getUserLabel'
import { UserPermission } from 'utils/user/types'
import { Taxon } from './taxa'

export type ServerOccurrence = any // TODO: Update this type

export interface ServerBestMachinePrediction {
  taxon: { id: number; name: string } | null
  algorithm: { id: number; name: string } | null
  score: number
}

export interface BestMachinePrediction {
  algorithmName?: string
  score: number
  scoreLabel: string
  taxonId?: string
  taxonName?: string
}

export class Occurrence {
  protected readonly _occurrence: ServerOccurrence
  private readonly _determinationTaxon: Taxon
  private readonly _images: { src: string }[] = []

  public constructor(occurrence: ServerOccurrence) {
    this._occurrence = occurrence

    this._determinationTaxon = new Taxon(occurrence.determination_details.taxon)

    this._images = occurrence.detection_images
      .filter((src: string) => !!src.length)
      .map((src: string) => ({ src }))
  }

  get bestMachinePrediction(): BestMachinePrediction | undefined {
    const prediction: ServerBestMachinePrediction | null | undefined =
      this._occurrence.best_machine_prediction

    if (!prediction || prediction.score === null) {
      return undefined
    }

    return {
      algorithmName: prediction.algorithm?.name,
      score: prediction.score,
      scoreLabel: prediction.score.toFixed(2),
      taxonId: prediction.taxon ? `${prediction.taxon.id}` : undefined,
      taxonName: prediction.taxon?.name,
    }
  }

  get createdAt(): Date {
    return new Date(this._occurrence.created_at)
  }

  get updatedAt(): Date | undefined {
    if (!this._occurrence.updated_at) {
      return undefined
    }

    return new Date(this._occurrence.updated_at)
  }

  get dateLabel(): string {
    return getFormatedDateString({
      date: new Date(this.firstAppearanceTimestamp),
    })
  }

  get deploymentId(): string | undefined {
    return this._occurrence.deployment
      ? `${this._occurrence.deployment.id}`
      : undefined
  }

  get deploymentLabel(): string | undefined {
    return this._occurrence.deployment?.name
  }

  get determinationId(): string {
    return `${this._occurrence.determination.id}`
  }

  get determinationIdentificationId(): string | undefined {
    const determinationIdentification =
      this._occurrence.determination_details?.identification

    return determinationIdentification
      ? `${determinationIdentification.id}`
      : undefined
  }

  get determinationPredictionId(): string | undefined {
    const determinationPrediction =
      this._occurrence.determination_details?.prediction

    return determinationPrediction ? `${determinationPrediction.id}` : undefined
  }

  get determinationScore(): number | undefined {
    const score = this._occurrence.determination_details.score

    if (score || score === 0) {
      return score
    }

    if (!score) {
      return undefined
    }
  }

  get determinationScoreLabel(): string | undefined {
    if (this.determinationScore !== undefined) {
      return this.determinationScore.toFixed(2)
    }

    return undefined
  }

  // A verification stores a fixed score of 1.0, so verified rows show the model's own score instead.
  get displayScore(): number | undefined {
    if (this.determinationVerified && this.bestMachinePrediction) {
      return this.bestMachinePrediction.score
    }

    return this.determinationScore
  }

  // The shown score belongs to the model's taxon. When a person verified a different
  // taxon, a coloured ring would rate the person's taxon, so the ring is neutral.
  get displayScoreIsNeutral(): boolean {
    const prediction = this.bestMachinePrediction

    return (
      this.determinationVerified &&
      !!prediction &&
      prediction.taxonId !== this.determinationTaxon.id
    )
  }

  get displayScoreTooltip(): string {
    if (!this.determinationVerified) {
      return translate(STRING.MACHINE_PREDICTION_SCORE, {
        score: `${this.determinationScore}`,
      })
    }

    const verifiedBy = translate(STRING.VERIFIED_BY, {
      name: this.determinationVerifiedBy.name,
    })
    const prediction = this.bestMachinePrediction

    if (!prediction) {
      return verifiedBy
    }

    const machinePrediction = translate(STRING.BEST_MACHINE_PREDICTION_SCORE, {
      score: prediction.scoreLabel,
      taxon: prediction.taxonName ?? translate(STRING.VALUE_NOT_AVAILABLE),
    })
    const model = prediction.algorithmName
      ? `\n${translate(STRING.BEST_MACHINE_PREDICTION_MODEL, {
          algorithm: prediction.algorithmName,
        })}`
      : ''

    return `${verifiedBy}\n\n${machinePrediction}${model}`
  }

  get determinationTaxon(): Taxon {
    return this._determinationTaxon
  }

  get determinationVerified(): boolean {
    return !!this._occurrence.determination_details.identification
  }

  get determinationVerifiedBy() {
    const verifiedBy =
      this._occurrence.determination_details.identification?.user

    return verifiedBy
      ? {
          id: `${verifiedBy.id}`,
          name: getUserLabel(verifiedBy),
        }
      : { name: getUserLabel(null) }
  }

  get durationLabel(): string | undefined {
    return this._occurrence.duration_label?.length
      ? this._occurrence.duration_label
      : undefined
  }

  get displayName(): string {
    return `${this.determinationTaxon.name} #${this.id}`
  }

  get firstAppearanceTimestamp(): string {
    // Return the timestamp of the first image where this occurrence appeared, in ISO format
    return this._occurrence.first_appearance_timestamp
  }

  get id(): string {
    return `${this._occurrence.id}`
  }

  get images(): { src: string }[] {
    return this._images
  }

  get numDetections(): number {
    return this._occurrence.detections_count
  }

  get sessionId(): string | undefined {
    if (!this._occurrence.event) {
      return undefined
    }

    return `${this._occurrence.event.id}`
  }

  get sessionLabel(): string | undefined {
    if (!this._occurrence.event) {
      return undefined
    }

    return this._occurrence.event.name
  }

  get timeLabel(): string {
    return getFormatedTimeString({
      date: new Date(this.firstAppearanceTimestamp),
      options: { second: true },
    })
  }

  get userPermissions(): UserPermission[] {
    return this._occurrence.user_permissions
  }

  userAgreed(userId: string, taxonId?: string): boolean {
    return this._occurrence.identifications?.some((identification: any) => {
      if (!identification.user) {
        return false
      }

      if (identification.withdrawn) {
        return false
      }

      const identificationTaxonId = `${identification.taxon.id}`
      const identificationUserId = `${identification.user.id}`

      if (taxonId && taxonId !== identificationTaxonId) {
        return false
      }

      return (
        identificationTaxonId === this.determinationTaxon.id &&
        identificationUserId === userId
      )
    })
  }
}
