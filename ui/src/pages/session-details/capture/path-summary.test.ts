import { PathFrame } from 'data-services/models/occurrence-path'
import { summarizePath } from './path-summary'

const at = (minute: number) => new Date(2026, 8, 1, 22, minute)

const frame = (timestamp: Date | null): PathFrame => ({
  bbox: [],
  captureHeight: null,
  captureId: 'c1',
  captureWidth: null,
  detectionId: 'd1',
  timestamp,
})

describe('summarizePath', () => {
  test('counts every detection and spans the first to the last dated one', () => {
    const summary = summarizePath([frame(at(10)), frame(at(20)), frame(null)])

    expect(summary).toEqual({ count: 3, end: at(20), start: at(10) })
  })

  test('a single detection starts and ends at the same time', () => {
    const summary = summarizePath([frame(at(10))])

    expect(summary).toEqual({ count: 1, end: at(10), start: at(10) })
  })

  test('a path with no dated detection has a count but no times', () => {
    const summary = summarizePath([frame(null)])

    expect(summary).toEqual({ count: 1, end: undefined, start: undefined })
  })
})
