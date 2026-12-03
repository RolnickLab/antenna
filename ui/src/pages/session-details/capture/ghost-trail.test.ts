import { PathFrame } from 'data-services/models/occurrence-path'
import { buildTrail, getIoU, MAX_GHOST_BOXES } from './ghost-trail'

const path = (length: number): PathFrame[] =>
  Array.from({ length }, (_, index) => ({
    bbox: [10 + index * 40, 10, 40 + index * 40, 40],
    captureHeight: 200,
    captureId: `c${index}`,
    captureWidth: 300,
    cropUrl: `https://example.test/${index}.jpg`,
    detectionId: `d${index}`,
    timestamp: new Date(2026, 8, 1, 22, index),
  }))

const byId = (frames: PathFrame[], captureId: string) =>
  buildTrail(frames, captureId)

describe('buildTrail', () => {
  it('skips a frame without a box, so the path line has no NaN point', () => {
    const frames = path(5)
    frames[1] = { ...frames[1], bbox: [] }
    const { ghosts, points } = byId(frames, 'c2')

    expect(points).not.toContain('NaN')
    expect(points.split(' ')).toHaveLength(4)
    expect(ghosts.map((ghost) => ghost.id)).not.toContain('d1')
  })

  it('never draws a path frame solid, so only the capture on screen looks live', () => {
    const { ghosts } = byId(path(20), 'c10')

    expect(ghosts.length).toBeGreaterThan(0)
    ghosts.forEach((ghost) => expect(ghost.opacity).toBeLessThan(1))
  })

  it('fades a frame further from the capture on screen than its neighbour', () => {
    const { ghosts } = byId(path(20), 'c10')
    const near = ghosts.find((ghost) => ghost.distance === 1)
    const far = ghosts.find((ghost) => ghost.distance === 5)

    expect(near && far && near.opacity > far.opacity).toBe(true)
  })

  it('holds the fade at a floor, so the furthest frame drawn is still visible', () => {
    const { ghosts } = byId(path(20), 'c10')

    ghosts.forEach((ghost) => expect(ghost.opacity).toBeGreaterThanOrEqual(0.2))
  })

  it('stacks a nearer frame over a further one', () => {
    const { ghosts } = byId(path(20), 'c10')
    const near = ghosts.find((ghost) => ghost.distance === 1)
    const far = ghosts.find((ghost) => ghost.distance === 5)

    expect(near && far && near.zIndex > far.zIndex).toBe(true)
  })

  it('leaves the frame on screen to its own live box but still counts it as shown', () => {
    const { ghosts, shownCount } = byId(path(20), 'c10')

    expect(ghosts.map((ghost) => ghost.id)).not.toContain('d10')
    expect(shownCount).toBe(ghosts.length + 1)
  })

  it('draws no more neighbours than the cap either side of the capture on screen', () => {
    const { ghosts } = byId(path(40), 'c20')

    expect(ghosts).toHaveLength(MAX_GHOST_BOXES)
    ghosts.forEach((ghost) =>
      expect(ghost.distance).toBeLessThanOrEqual(MAX_GHOST_BOXES / 2)
    )
  })

  it('numbers a frame by its place in the whole track, not in the part drawn', () => {
    const { ghosts, total } = byId(path(40), 'c20')
    const first = ghosts[0]

    expect(total).toBe(40)
    // The first box drawn is eight frames back, so it is the thirteenth of forty.
    expect(first.position).toBe(13)
  })

  it('separates the frames before the capture on screen from the ones after', () => {
    const { ghosts } = byId(path(20), 'c10')

    expect(ghosts.find((ghost) => ghost.id === 'd9')?.isEarlier).toBe(true)
    expect(ghosts.find((ghost) => ghost.id === 'd11')?.isEarlier).toBe(false)
  })

  it('treats every frame as a ghost when the capture on screen holds none', () => {
    const { ghosts, shownCount } = byId(path(6), 'elsewhere')

    expect(ghosts.map((ghost) => ghost.id)).toContain('d0')
    expect(shownCount).toBe(ghosts.length)
  })

  it('reads direction from the clock when no frame sits on the capture viewed', () => {
    // Extending a track puts the viewer on captures the track does not cover, so the
    // track's order cannot say which frames come before the one on screen.
    const viewed = new Date(2026, 8, 1, 22, 2, 30)
    const { ghosts } = buildTrail(path(5), 'elsewhere', viewed)

    expect(ghosts.find((ghost) => ghost.id === 'd1')?.isEarlier).toBe(true)
    expect(ghosts.find((ghost) => ghost.id === 'd4')?.isEarlier).toBe(false)
  })

  it('measures the gap from the capture being viewed, signed by direction', () => {
    const viewed = new Date(2026, 8, 1, 22, 2)
    const { ghosts } = buildTrail(path(5), 'c2', viewed)

    // The helper spaces frames a minute apart, so index 1 is a minute before the
    // capture on screen and index 4 is two minutes after it.
    expect(ghosts.find((ghost) => ghost.id === 'd1')?.offsetSeconds).toBe(-60)
    expect(ghosts.find((ghost) => ghost.id === 'd4')?.offsetSeconds).toBe(120)
  })

  it('reports no gap for a frame with no timestamp', () => {
    const frames = path(3)
    frames[0] = { ...frames[0], timestamp: null }
    const { ghosts } = buildTrail(frames, 'c1', new Date(2026, 8, 1, 22, 1))

    expect(ghosts.find((ghost) => ghost.id === 'd0')?.offsetSeconds).toBeNull()
  })

  it('reports no gap when the capture being viewed has no timestamp of its own', () => {
    const { ghosts } = byId(path(4), 'c1')

    ghosts.forEach((ghost) => expect(ghost.offsetSeconds).toBeNull())
  })

  it('keeps the fade under its ceiling when no frame sits on the capture viewed', () => {
    const { ghosts } = byId(path(6), 'elsewhere')

    expect(ghosts.length).toBeGreaterThan(0)
    ghosts.forEach((ghost) => {
      expect(ghost.opacity).toBeLessThanOrEqual(0.75)
      expect(ghost.distance).toBeGreaterThanOrEqual(1)
    })
  })
})

// A resting insect: the box shifts by a pixel between detections, an IoU of about 0.94.
const resting = (length: number, from = 0): PathFrame[] =>
  path(length).map((frame, index) => ({
    ...frame,
    bbox: [100 + (index % 2), 100, 130 + (index % 2), 130],
    captureId: `c${from + index}`,
    detectionId: `d${from + index}`,
    timestamp: new Date(2026, 8, 1, 22, from + index),
  }))

describe('buildTrail at rest', () => {
  it('collapses overlapping neighbours into one box with no ghosts and no line', () => {
    const frames = resting(12)
    const { ghosts, points, rest, shownCount } = byId(frames, 'c5')

    expect(
      getIoU(
        { x: 100, y: 100, width: 30, height: 30 },
        { x: 101, y: 100, width: 30, height: 30 }
      )
    ).toBeGreaterThan(0.9)
    expect(ghosts).toHaveLength(0)
    expect(points).toBe('')
    expect(rest?.frames).toHaveLength(12)
    expect(rest?.frames[0].timestamp).toEqual(new Date(2026, 8, 1, 22, 0))
    expect(rest?.frames[11].timestamp).toEqual(new Date(2026, 8, 1, 22, 11))
    expect(shownCount).toBe(12)
  })

  it('draws a moving insect as ghosts, with no resting box', () => {
    const { ghosts, rest } = byId(path(10), 'c5')

    expect(rest).toBeUndefined()
    expect(ghosts).toHaveLength(9)
  })

  it('collapses only the rest and measures the moves from its edge', () => {
    const moving = path(10).slice(6)
    const frames = [...resting(6), ...moving]
    const { ghosts, points, rest } = byId(frames, 'c2')

    expect(rest?.frames.map((frame) => frame.detectionId)).toEqual([
      'd0',
      'd1',
      'd2',
      'd3',
      'd4',
      'd5',
    ])
    expect(ghosts.map((ghost) => [ghost.id, ghost.distance])).toEqual([
      ['d6', 1],
      ['d7', 2],
      ['d8', 3],
      ['d9', 4],
    ])
    // The line joins the one resting box to the four moves.
    expect(points.split(' ')).toHaveLength(5)
  })

  it('collapses only the part of a slow crawl that still overlaps the detection on screen', () => {
    // Each step moves 3 of 30 pixels, so neighbours overlap but drift apart over a few steps.
    const frames = path(20).map((frame, index) => ({
      ...frame,
      bbox: [100 + index * 3, 100, 130 + index * 3, 130],
    }))
    const { ghosts, rest } = byId(frames, 'c10')

    expect(rest?.frames.map((frame) => frame.detectionId)).toEqual([
      'd8',
      'd9',
      'd10',
      'd11',
      'd12',
    ])
    expect(ghosts.length).toBeGreaterThan(0)
  })

  it('leaves a single overlapping neighbour as a ghost', () => {
    const frames = [...resting(2), ...path(6).slice(2)]
    const { ghosts, rest } = byId(frames, 'c1')

    expect(rest).toBeUndefined()
    expect(ghosts.map((ghost) => ghost.id)).toContain('d0')
  })

  it('does not collapse when the capture on screen holds no detection of the occurrence', () => {
    const { ghosts, rest } = byId(resting(5), 'elsewhere')

    expect(rest).toBeUndefined()
    expect(ghosts).toHaveLength(5)
  })
})
