import { Occurrence } from './occurrence'

const MACHINE_PREDICTION = {
  taxon: { id: 2, name: 'Noctua pronuba' },
  algorithm: { id: 3, name: 'Test species classifier' },
  score: 0.3123,
}

const serverOccurrence = ({
  verified,
  bestMachinePrediction = MACHINE_PREDICTION,
}: {
  verified: boolean
  bestMachinePrediction?: typeof MACHINE_PREDICTION | null
}) => ({
  id: 1,
  detection_images: [],
  determination: { id: 1 },
  determination_details: {
    taxon: { id: 1, name: 'Agrotis ipsilon', rank: 'SPECIES' },
    identification: verified ? { id: 5, user: { id: 7, name: 'Ada' } } : null,
    prediction: verified ? null : { id: 9 },
    score: verified ? 1.0 : 0.3123,
  },
  best_machine_prediction: bestMachinePrediction,
})

describe('Occurrence score for display', () => {
  test('a verified occurrence shows the machine score, not the fixed 1.0', () => {
    const occurrence = new Occurrence(serverOccurrence({ verified: true }))

    expect(occurrence.determinationScore).toBe(1.0)
    expect(occurrence.displayScore).toBe(0.3123)
    expect(occurrence.bestMachinePrediction).toEqual({
      algorithmName: 'Test species classifier',
      score: 0.3123,
      scoreLabel: '0.31',
      taxonId: '2',
      taxonName: 'Noctua pronuba',
    })
    expect(occurrence.displayScoreTooltip).toBe(
      'Verified by\nAda\n\nBest machine prediction\nNoctua pronuba (0.31)\nby Test species classifier'
    )
  })

  test('a verified occurrence without a machine prediction keeps its score', () => {
    const occurrence = new Occurrence(
      serverOccurrence({ verified: true, bestMachinePrediction: null })
    )

    expect(occurrence.bestMachinePrediction).toBeUndefined()
    expect(occurrence.displayScore).toBe(1.0)
    expect(occurrence.displayScoreTooltip).toBe('Verified by\nAda')
  })

  test('an unverified occurrence shows its determination score', () => {
    const occurrence = new Occurrence(serverOccurrence({ verified: false }))

    expect(occurrence.displayScore).toBe(0.3123)
    expect(occurrence.displayScoreTooltip).toBe(
      'Machine prediction score\n0.3123'
    )
  })

  test('a verification that disagrees with the model shows a neutral ring', () => {
    // The person chose taxon 1; the model's best prediction is taxon 2.
    const occurrence = new Occurrence(serverOccurrence({ verified: true }))

    expect(occurrence.displayScoreIsNeutral).toBe(true)
  })

  test('a verification that agrees with the model keeps the coloured ring', () => {
    const occurrence = new Occurrence(
      serverOccurrence({
        verified: true,
        bestMachinePrediction: {
          ...MACHINE_PREDICTION,
          taxon: { id: 1, name: 'Agrotis ipsilon' },
        },
      })
    )

    expect(occurrence.displayScore).toBe(0.3123)
    expect(occurrence.displayScoreIsNeutral).toBe(false)
  })

  test('an unverified occurrence never shows a neutral ring', () => {
    const occurrence = new Occurrence(serverOccurrence({ verified: false }))

    expect(occurrence.displayScoreIsNeutral).toBe(false)
  })

  test('a verified occurrence without a machine prediction keeps the coloured ring', () => {
    const occurrence = new Occurrence(
      serverOccurrence({ verified: true, bestMachinePrediction: null })
    )

    expect(occurrence.displayScoreIsNeutral).toBe(false)
  })
})
