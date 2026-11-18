import {
  FRAMES_PER_PAGE,
  getPageCount,
  getPageOf,
  getPageRange,
} from './frame-pages'

describe('detection strip pages', () => {
  test('an occurrence with no detections still has one, empty, page', () => {
    expect(getPageCount(0)).toBe(1)
  })

  test('a partial last page counts as a page', () => {
    expect(getPageCount(FRAMES_PER_PAGE + 1)).toBe(2)
  })

  test('a linked detection opens the page that holds it', () => {
    expect(getPageOf(0)).toBe(0)
    expect(getPageOf(FRAMES_PER_PAGE - 1)).toBe(0)
    expect(getPageOf(FRAMES_PER_PAGE)).toBe(1)
  })

  test('a detection that is not in the occurrence opens the first page', () => {
    expect(getPageOf(-1)).toBe(0)
  })

  test('the range of the last page stops at the total', () => {
    expect(getPageRange(1, FRAMES_PER_PAGE + 5)).toEqual({
      start: FRAMES_PER_PAGE + 1,
      end: FRAMES_PER_PAGE + 5,
    })
  })
})
