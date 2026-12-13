import { PathFrame } from 'data-services/models/occurrence-path'
import { getTrackNavigation } from './track-navigation'

const at = (minute: number) => new Date(2026, 8, 1, 22, minute)

const frame = (minute: number | null, id = `${minute}`): PathFrame => ({
  bbox: [0, 0, 1, 1],
  captureHeight: null,
  captureId: `c${id}`,
  captureWidth: null,
  detectionId: `d${id}`,
  timestamp: minute === null ? null : at(minute),
})

// Path order, as convertPath returns it: earliest first, undated last.
const PATH = [frame(10), frame(20), frame(30)]

describe('getTrackNavigation', () => {
  test('a capture holding a frame steps to its neighbours in the path', () => {
    const navigation = getTrackNavigation({
      captureDate: at(20),
      captureId: 'c20',
      path: PATH,
    })

    expect(navigation.position).toEqual({ kind: 'frame', index: 2 })
    expect(navigation.previous?.detectionId).toBe('d10')
    expect(navigation.next?.detectionId).toBe('d30')
    expect(navigation.first?.detectionId).toBe('d10')
    expect(navigation.last?.detectionId).toBe('d30')
  })

  test('a capture holding two frames steps past both to the next capture', () => {
    const twice = { ...frame(20, 'second'), captureId: 'c20' }
    const navigation = getTrackNavigation({
      captureDate: at(20),
      captureId: 'c20',
      path: [frame(10), frame(20), twice, frame(30)],
    })

    expect(navigation.previous?.detectionId).toBe('d10')
    expect(navigation.next?.detectionId).toBe('d30')
  })

  test('a capture the path skips steps to the nearest frame on either side', () => {
    const navigation = getTrackNavigation({
      captureDate: at(25),
      captureId: 'c25',
      path: PATH,
    })

    expect(navigation.position).toEqual({ kind: 'between', before: 2 })
    expect(navigation.previous?.detectionId).toBe('d20')
    expect(navigation.next?.detectionId).toBe('d30')
  })

  test('a capture before the first frame has no earlier frame to step to', () => {
    const navigation = getTrackNavigation({
      captureDate: at(5),
      captureId: 'c5',
      path: PATH,
    })

    expect(navigation.position).toEqual({ kind: 'before-first' })
    expect(navigation.previous).toBeUndefined()
    expect(navigation.next?.detectionId).toBe('d10')
  })

  test('a capture after the last frame has no later frame to step to', () => {
    const navigation = getTrackNavigation({
      captureDate: at(40),
      captureId: 'c40',
      path: PATH,
    })

    expect(navigation.position).toEqual({ kind: 'after-last' })
    expect(navigation.previous?.detectionId).toBe('d30')
    expect(navigation.next).toBeUndefined()
  })

  test('an undated frame is last, the same place the path line draws it', () => {
    const path = [frame(10), frame(20), frame(null, 'undated')]
    const navigation = getTrackNavigation({
      captureDate: at(10),
      captureId: 'c10',
      path,
    })

    expect(navigation.first?.detectionId).toBe('d10')
    expect(navigation.last?.detectionId).toBe('dundated')
  })

  test('an undated frame is not a time neighbour of a skipped capture', () => {
    const navigation = getTrackNavigation({
      captureDate: at(25),
      captureId: 'c25',
      path: [frame(10), frame(20), frame(null, 'undated')],
    })

    expect(navigation.position).toEqual({ kind: 'after-last' })
    expect(navigation.previous?.detectionId).toBe('d20')
    expect(navigation.next).toBeUndefined()
  })
})
