import { act, fireEvent, render, screen } from '@testing-library/react'
import { CaptureDetection } from 'data-services/models/capture'
import { createRef } from 'react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { ReactZoomPanPinchRef } from 'react-zoom-pan-pinch'
import { Capture, CaptureDetections } from './capture'
import {
  CaptureGhostTrail,
  LABEL_MIN_OPACITY,
  REST_LABEL_OFFSET,
} from './capture-ghost-trail'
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

// The z-index of the live boxes' layer, .detections in capture.module.scss.
const LIVE_BOXES_Z = 30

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

describe('path labels', () => {
  // Frames 1 to 3 sit in one spot around the capture on screen, so they fold into one
  // box with a summary badge. Frames 0 and 4 are drawn as faded boxes with a time label.
  const BOXES = [
    [10, 10, 40, 40],
    [100, 10, 130, 40],
    [100, 10, 130, 40],
    [100, 10, 130, 40],
    [200, 10, 230, 40],
  ]
  const path = BOXES.map((bbox, index) => ({
    bbox,
    captureHeight: 200,
    captureId: `c${index}`,
    captureWidth: 300,
    detectionId: `d${index}`,
    timestamp: new Date(2026, 8, 1, 22, index),
  }))

  const renderTrail = () =>
    render(
      <CaptureGhostTrail
        onSelectFrame={jest.fn()}
        trail={buildTrail(path, 'c2', path[2].timestamp)}
        zoom={4}
      />
    )

  test('the summary badge sits above the live boxes and starts below the selected ring', () => {
    renderTrail()
    const badge = screen.getByText(/3 detections/)

    expect(Number(badge.style.zIndex)).toBeGreaterThan(LIVE_BOXES_Z)
    expect(badge.style.getPropertyValue('--label-offset')).toBe(
      `${REST_LABEL_OFFSET}px`
    )
  })

  test('a time label sits above the live boxes and stays readable on a faded box', () => {
    // Give the layer a size, so the labels have room and are placed without a hover.
    const restore = [
      ['clientWidth', 900],
      ['clientHeight', 600],
    ].map(([key, value]) => {
      const original = Object.getOwnPropertyDescriptor(
        HTMLElement.prototype,
        key
      )
      Object.defineProperty(HTMLElement.prototype, key, {
        configurable: true,
        get: () => value,
      })
      return () =>
        original && Object.defineProperty(HTMLElement.prototype, key, original)
    })

    try {
      renderTrail()
      const label = screen.getByText('+2 min')

      expect(Number(label.style.zIndex)).toBeGreaterThan(LIVE_BOXES_Z)
      expect(Number(label.style.opacity)).toBeGreaterThanOrEqual(
        LABEL_MIN_OPACITY
      )
    } finally {
      restore.forEach((undo) => undo())
    }
  })
})
