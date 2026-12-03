import { buildDetectionLink } from './useActiveDetection'

const BASE = 'http://example.test/projects/1/sessions/2'

describe('buildDetectionLink', () => {
  it('keeps the capture already in the link, so the detection can be found', () => {
    const link = buildDetectionLink(`${BASE}?capture=55`, '901')

    expect(link).toContain('capture=55')
    expect(link).toContain('detection=901')
  })

  it('points an existing detection link at a different detection', () => {
    const link = buildDetectionLink(`${BASE}?capture=55&detection=111`, '222')

    expect(link).toContain('detection=222')
    expect(link).not.toContain('detection=111')
  })

  it('adds the detection to a link that carries none', () => {
    expect(buildDetectionLink(BASE, '901')).toContain('detection=901')
  })

  it("selects only the detection's own occurrence, not the sender's selection", () => {
    const link = buildDetectionLink(
      `${BASE}?capture=55&occurrence=77&occurrence=88`,
      '901',
      '88'
    )
    const params = new URL(link).searchParams

    expect(params.getAll('occurrence')).toEqual(['88'])
    expect(params.get('capture')).toBe('55')
    expect(link).toContain(`${BASE}`)
  })

  it('drops the selection when the detection has no occurrence', () => {
    const link = buildDetectionLink(`${BASE}?occurrence=77`, '901')

    expect(new URL(link).searchParams.has('occurrence')).toBe(false)
  })
})
