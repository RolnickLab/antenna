import { act, fireEvent, render, screen } from '@testing-library/react'
import { CopyLinkButton } from './copy-link-button'

// The real module reads Vite's import.meta, which Jest cannot compile.
jest.mock('utils/constants', () => ({
  SCORE_THRESHOLDS: { ALERT: 0.6, WARNING: 0.8 },
}))

const setClipboard = (clipboard?: Partial<Clipboard>) =>
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: clipboard,
  })

const clickCopy = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
  })
}

describe('CopyLinkButton', () => {
  test('says the link was copied', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined)
    setClipboard({ writeText })
    render(<CopyLinkButton value="https://example.test/a" />)

    await clickCopy()

    expect(writeText).toHaveBeenCalledWith('https://example.test/a')
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument()
  })

  test('says so when the clipboard refuses the copy', async () => {
    setClipboard({
      writeText: jest.fn().mockRejectedValue(new Error('denied')),
    })
    render(<CopyLinkButton value="https://example.test/a" />)

    await clickCopy()

    expect(
      screen.getByRole('button', { name: 'Could not copy the link' })
    ).toBeInTheDocument()
  })

  test('says so when the page has no clipboard, as on plain HTTP', async () => {
    setClipboard(undefined)
    render(<CopyLinkButton value="https://example.test/a" />)

    await clickCopy()

    expect(
      screen.getByRole('button', { name: 'Could not copy the link' })
    ).toBeInTheDocument()
  })
})
