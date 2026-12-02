import { getFormatedDateString } from 'utils/date/getFormatedDateString/getFormatedDateString'
import { getFormatedTimeString } from 'utils/date/getFormatedTimeString/getFormatedTimeString'
import { getUserLabel } from 'utils/user/getUserLabel'
import { UserPermission } from 'utils/user/types'
import { Taxon } from './taxa'

export type ServerOccurrence = any // TODO: Update this type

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

  get createdAt(): Date {
    return new Date(this._occurrence.created_at)
  }

  get updatedAt(): Date | undefined {
    if (!this._occurrence.updated_at) {
      return undefined
    }

    return new Date(this._occurrence.updated_at)
  }

  // Cosine similarity to the seed of a similarity-sorted list: undefined when the list is not
  // sorted that way, null when this occurrence has no vector to compare.
  get visualSimilarity(): number | null | undefined {
    return this._occurrence.visual_similarity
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

  get movementLabel(): string | undefined {
    const pathLength = this._occurrence.path_length

    return typeof pathLength === 'number'
      ? `${Math.round(pathLength * 1000) / 10}%`
      : undefined
  }

  get labelAgreementLabel(): string | undefined {
    const agreement = this._occurrence.label_agreement

    return typeof agreement === 'number'
      ? `${Math.round(agreement * 1000) / 10}%`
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
