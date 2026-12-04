import { act, fireEvent, render, screen } from '@testing-library/react'
import { CopyLinkButton } from './copy-link-button'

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

  test.each([
    [
      'refuses the copy',
      { writeText: jest.fn().mockRejectedValue(new Error()) },
    ],
    ['is missing, as on plain HTTP', undefined],
  ])('says so when the clipboard %s', async (_, clipboard) => {
    setClipboard(clipboard)
    render(<CopyLinkButton value="https://example.test/a" />)

    await clickCopy()

    expect(
      screen.getByRole('button', { name: 'Could not copy the link' })
    ).toBeInTheDocument()
  })
})
