import { render, screen } from '@testing-library/react'
import { CaptureGhostTrail } from './capture-ghost-trail'
import { getGhostFrame } from './ghost-frame'
import { buildTrail } from './ghost-trail'

// Lays the layer out at 900 x 600 when it is first observed, so labels have room and
// are placed without a hover.
class LaidOutObserver {
  constructor(private callback: ResizeObserverCallback) {}
  observe(element: Element) {
    Object.defineProperty(element, 'clientWidth', { value: 900 })
    Object.defineProperty(element, 'clientHeight', { value: 600 })
    this.callback([], this as unknown as ResizeObserver)
  }
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  window.ResizeObserver = LaidOutObserver as unknown as typeof ResizeObserver
})

test("a far box's time label is drawn stronger than the faded box itself", () => {
  // Frames 0 and 4 are faded boxes either side of frame 2, the capture on screen.
  const path = [10, 50, 100, 150, 200].map((left, index) => ({
    bbox: [left, 10, left + 30, 40],
    captureHeight: 200,
    captureId: `c${index}`,
    captureWidth: 300,
    detectionId: `d${index}`,
    timestamp: new Date(2026, 8, 1, 22, index),
  }))
  render(
    <CaptureGhostTrail
      onSelectFrame={jest.fn()}
      trail={buildTrail(path, 'c2', path[2].timestamp)}
      zoom={4}
    />
  )
  const label = screen.getByText('+2 min')
  // Named the way the component names it, so the test holds in any locale's clock.
  const box = screen.getByRole('button', {
    name: getGhostFrame(path[4], false).label,
  })

  expect(Number(label.style.opacity)).toBeGreaterThan(Number(box.style.opacity))
})
