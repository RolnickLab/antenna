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

describe('getLabelRect at a zoom', () => {
  it('shrinks the footprint by the zoom, since labels keep one on-screen size', () => {
    const atOne = getLabelRect(box(10, 10), '+20 s', size)
    const atFour = getLabelRect(box(10, 10), '+20 s', size, 4)

    expect(atFour.width).toBeCloseTo(atOne.width / 4)
    expect(atFour.height).toBeCloseTo(atOne.height / 4)
    // Still centred under the same box.
    expect(atFour.left + atFour.width / 2).toBeCloseTo(
      atOne.left + atOne.width / 2
    )
  })

  it('keeps two labels zoomed in that would overlap at full view', () => {
    const labels = (zoom: number) => [
      { id: 'a', rect: getLabelRect(box(10, 10), '+20 s', size, zoom) },
      { id: 'b', rect: getLabelRect(box(13, 10), '+40 s', size, zoom) },
    ]

    expect([...placeLabels(labels(1))]).toEqual(['a'])
    expect([...placeLabels(labels(4))]).toEqual(['a', 'b'])
  })
})

describe('getLabelRect offset', () => {
  it('moves a label down by an on-screen offset, divided by the zoom', () => {
    const near = getLabelRect(box(10, 10), '+20 s', size, 4)
    const clear = getLabelRect(box(10, 10), '+20 s', size, 4, 10)

    expect(clear.top - near.top).toBeCloseTo((10 - 3) / 4)
  })
})
