import { act, fireEvent, render, screen } from '@testing-library/react'
import { CaptureDetection } from 'data-services/models/capture'
import { createRef } from 'react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { ReactZoomPanPinchRef } from 'react-zoom-pan-pinch'
import { Capture, CaptureDetections } from './capture'
import { CaptureGhostTrail } from './capture-ghost-trail'
import { buildTrail } from './ghost-trail'

// The detail dialog pulls in the whole occurrence page, which these tests never open.
// The real module reads Vite's import.meta, which Jest cannot compile.
jest.mock('utils/constants', () => ({
  SCORE_THRESHOLDS: { ALERT: 0.6, WARNING: 0.8 },
}))
// A path is only fetched after "Show path", which these tests never press.
jest.mock('data-services/hooks/occurrences/useOccurrencePath', () => ({
  useOccurrencePath: () => ({ isFetching: false, isLoading: false }),
}))
jest.mock('pages/occurrence-details/occurrence-details', () => ({
  OccurrenceDetails: () => null,
  TABS: { FIELDS: 'fields' },
}))

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const STYLE = { height: '10%', left: '10%', top: '10%', width: '10%' }

const detection = (
  id: string,
  extra: Partial<CaptureDetection> = {}
): CaptureDetection => ({
  bbox: [0, 0, 10, 10],
  id,
  label: `Species ${id}`,
  occurrenceMeetsCriteria: true,
  score: 0.8,
  scoreLabel: '0.80',
  ...extra,
})

const renderDetections = (
  detections: CaptureDetection[],
  initialEntry = '/sessions/1'
) =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <CaptureDetections
        boxStyles={Object.fromEntries(detections.map((d) => [d.id, STYLE]))}
        defaultFilters={false}
        detections={detections}
        onHidePath={jest.fn()}
        onShowPath={jest.fn()}
        showDetections
      />
    </MemoryRouter>
  )

// The detection box is the only toggle button; the panel repeats the name as a plain button.
const box = (name: RegExp) =>
  screen
    .getAllByRole('button', { name })
    .find((button) => button.hasAttribute('aria-pressed')) as HTMLElement
const closeButton = () =>
  screen.queryByRole('button', { name: 'Hide this panel' })

beforeAll(() => {
  window.ResizeObserver = ResizeObserverStub
})

describe('detection panels on a capture', () => {
  test('the close button puts away a panel opened by hovering', () => {
    renderDetections([detection('1', { occurrenceId: '11' })])

    fireEvent.mouseEnter(box(/Species 1/))
    expect(closeButton()).toBeInTheDocument()

    fireEvent.click(closeButton() as HTMLElement)
    expect(closeButton()).not.toBeInTheDocument()
  })

  test('Escape puts away a panel opened by hovering', () => {
    renderDetections([detection('1', { occurrenceId: '11' })])

    fireEvent.mouseEnter(box(/Species 1/))
    expect(closeButton()).toBeInTheDocument()

    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: 'Escape',
    })
    expect(closeButton()).not.toBeInTheDocument()
  })

  test('closing a selected panel keeps the occurrence selected', () => {
    renderDetections(
      [detection('1', { occurrenceId: '11' })],
      '/sessions/1?occurrence=11'
    )

    expect(box(/Species 1/)).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(closeButton() as HTMLElement)

    expect(closeButton()).not.toBeInTheDocument()
    expect(box(/Species 1/)).toHaveAttribute('aria-pressed', 'true')
  })

  test('a detection without an occurrence still shows its score on hover', () => {
    renderDetections([detection('2', { label: 'Loose detection' })])

    act(() => {
      fireEvent.mouseEnter(screen.getByRole('button', { name: /2/ }))
    })

    expect(screen.getAllByText('Loose detection').length).toBeGreaterThan(0)
    expect(screen.getAllByText('0.80').length).toBeGreaterThan(0)
  })
})

describe('a link to one detection', () => {
  let search = ''
  const LocationProbe = () => {
    search = useLocation().search
    return null
  }

  const renderCapture = (
    detections: CaptureDetection[],
    initialEntry: string,
    detectionsCaptureId = '5'
  ) =>
    render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <Capture
          captureId="5"
          defaultFilters={false}
          detections={detections}
          detectionsCaptureId={detectionsCaptureId}
          height={100}
          showDetections
          transformRef={createRef<ReactZoomPanPinchRef>()}
          width={100}
        />
        <LocationProbe />
      </MemoryRouter>
    )

  test('selects the occurrence that holds the detection, once', () => {
    renderCapture(
      [detection('1', { occurrenceId: '11' })],
      '/sessions/1?capture=5&detection=1'
    )

    expect(new URLSearchParams(search).getAll('occurrence')).toEqual(['11'])

    // Deselecting must stick while the link is still in the address bar.
    fireEvent.click(box(/Species 1/))
    expect(new URLSearchParams(search).getAll('occurrence')).toEqual([])
  })

  test('says so when the detection is not on the capture it opened', () => {
    renderCapture(
      [detection('1', { occurrenceId: '11' })],
      '/sessions/1?capture=5&detection=999'
    )

    expect(
      screen.getByText(
        'Detection 999 from the link is not shown on this capture'
      )
    ).toBeInTheDocument()
  })

  test('waits for the capture to load before saying the detection is missing', () => {
    renderCapture([], '/sessions/1?capture=5&detection=999', '4')

    expect(screen.queryByText(/from the link/)).not.toBeInTheDocument()
  })
})

describe('path labels at a zoom', () => {
  test('are scaled by the inverse of the zoom, so they keep one on-screen size', () => {
    const path = [0, 1, 2].map((index) => ({
      bbox: [10 + index * 40, 10, 40 + index * 40, 40],
      captureHeight: 200,
      captureId: `c${index}`,
      captureWidth: 300,
      detectionId: `d${index}`,
      timestamp: new Date(2026, 8, 1, 22, index),
    }))
    const { container } = render(
      <CaptureGhostTrail
        onSelectFrame={jest.fn()}
        trail={buildTrail(path, 'c1')}
        zoom={4}
      />
    )
    const layer = container.firstElementChild as HTMLElement

    expect(layer.style.getPropertyValue('--label-scale')).toBe('0.25')
  })
})
