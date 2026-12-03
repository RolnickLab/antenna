import { bboxToPercentCentre, bboxToPercentStyle } from './bbox'

describe('box geometry', () => {
  test('places a box as percentages of its own capture', () => {
    expect(bboxToPercentStyle([10, 20, 30, 60], 100, 200)).toEqual({
      height: '20%',
      left: '10%',
      top: '10%',
      width: '20%',
    })
    expect(bboxToPercentCentre([10, 20, 30, 60], 100, 200)).toEqual({
      x: 20,
      y: 20,
    })
  })

  test.each([
    ['missing', null],
    ['empty', []],
    ['short', [1, 2, 3]],
    ['not finite', [0, 0, NaN, 10]],
  ])('a %s box has no geometry, so no NaN reaches the path', (_, bbox) => {
    expect(bboxToPercentStyle(bbox, 100, 100)).toBeUndefined()
    expect(bboxToPercentCentre(bbox, 100, 100)).toBeUndefined()
  })

  test('a capture without stored dimensions has no geometry', () => {
    expect(bboxToPercentStyle([0, 0, 1, 1], null, 100)).toBeUndefined()
  })
})
