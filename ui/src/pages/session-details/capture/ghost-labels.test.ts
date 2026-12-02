import { getLabelRect, placeLabels } from './ghost-labels'

const size = { height: 600, width: 900 }
const box = (x: number, y: number) => ({ height: 5, width: 5, x, y })

describe('placeLabels', () => {
  it('hides a label that would overlap one placed nearer the detection on screen', () => {
    const shown = placeLabels([
      { id: 'near', rect: getLabelRect(box(10, 10), '+20 s', size) },
      { id: 'far', rect: getLabelRect(box(11, 10), '+40 s', size) },
    ])

    expect([...shown]).toEqual(['near'])
  })

  it('keeps every label that has room of its own', () => {
    const shown = placeLabels([
      { id: 'a', rect: getLabelRect(box(10, 10), '+20 s', size) },
      { id: 'b', rect: getLabelRect(box(50, 50), '+40 s', size) },
    ])

    expect([...shown]).toEqual(['a', 'b'])
  })

  it('gives way to an area already taken', () => {
    const taken = getLabelRect(box(10, 10), '12 detections · 22:00–22:11', size)
    const shown = placeLabels(
      [{ id: 'a', rect: getLabelRect(box(10, 10), '+20 s', size) }],
      [taken]
    )

    expect(shown.size).toBe(0)
  })
})
