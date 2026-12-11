import { convertPath } from './occurrence-path'

describe('a path from the occurrence detail', () => {
  const detection = (id: number, timestamp: string | null) => ({
    bbox: [1, 2, 3, 4],
    capture: { id: id * 10, height: 1080, width: 1920 },
    id,
    timestamp,
    url: `https://example.com/${id}.jpg`,
  })

  test('runs earliest first, whatever order the detail lists detections in', () => {
    const path = convertPath([
      detection(1, '2026-09-09T02:03:00'),
      detection(2, '2026-09-09T02:01:00'),
      detection(3, null),
      detection(4, '2026-09-09T02:02:00'),
    ])

    expect(path.map((frame) => frame.detectionId)).toEqual(['2', '4', '1', '3'])
    expect(path[0]).toMatchObject({
      bbox: [1, 2, 3, 4],
      captureHeight: 1080,
      captureId: '20',
      captureWidth: 1920,
      cropUrl: 'https://example.com/2.jpg',
    })
  })

  test('leaves out a detection without a capture, which has nowhere to be drawn', () => {
    const path = convertPath([
      { ...detection(1, '2026-09-09T02:01:00'), capture: null },
      detection(2, '2026-09-09T02:02:00'),
    ])

    expect(path.map((frame) => frame.detectionId)).toEqual(['2'])
  })

  test('keeps a detection without a box, with an empty box', () => {
    const path = convertPath([{ ...detection(1, null), bbox: null }])

    expect(path[0].bbox).toEqual([])
  })
})
