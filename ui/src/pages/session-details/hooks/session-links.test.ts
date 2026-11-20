import {
  buildDetectionLink,
  buildOccurrenceLink,
  buildSessionLink,
} from './session-links'

const BASE = 'http://example.test/projects/1/sessions/2'
// A reader who has selected three occurrences and followed an older detection link.
const BUSY = `${BASE}?capture=55&occurrence=77&occurrence=78&occurrence=79&detection=111`

const paramsOf = (link: string) =>
  Array.from(new URL(link).searchParams.entries())

describe('buildDetectionLink', () => {
  it('carries the capture, the one occurrence and the detection, and nothing else', () => {
    const link = buildDetectionLink(BUSY, {
      captureId: '55',
      detectionId: '901',
      occurrenceId: '78',
    })

    expect(link.startsWith(`${BASE}?`)).toBe(true)
    expect(paramsOf(link)).toEqual([
      ['capture', '55'],
      ['occurrence', '78'],
      ['detection', '901'],
    ])
  })

  it('names the capture even when the page URL has none yet', () => {
    // A session opened without parameters shows its first capture; the link must still
    // say which capture the detection is on.
    const link = buildDetectionLink(BASE, {
      captureId: '55',
      detectionId: '901',
    })

    expect(paramsOf(link)).toEqual([
      ['capture', '55'],
      ['detection', '901'],
    ])
  })
})

describe('buildOccurrenceLink', () => {
  it('selects the one occurrence and opens its details', () => {
    const link = buildOccurrenceLink(BUSY, {
      captureId: '55',
      occurrenceId: '78',
    })

    expect(paramsOf(link)).toEqual([
      ['capture', '55'],
      ['occurrence', '78'],
      ['details', '78'],
    ])
  })
})

describe('buildSessionLink', () => {
  it('drops every selection from the session address', () => {
    expect(buildSessionLink(BUSY)).toBe(BASE)
  })
})
