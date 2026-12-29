import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { STRING, translate } from 'utils/language'
import { AppMock } from 'utils/testHelpers'
import { AddTaxaListTaxonPopover } from './add-taxa-list-taxon-popover'

// Load the actual controls without pulling in unrelated styles from the UI kit.
jest.mock('nova-ui-kit', () => ({
  Button: jest.requireActual('nova-ui-kit/components/button').Button,
  Popover: jest.requireActual('nova-ui-kit/components/popover'),
  Tooltip: jest.requireActual('nova-ui-kit/components/tooltip'),
  BasicTooltip: jest.requireActual(
    'nova-ui-kit/components/tooltip/basic-tooltip'
  ).BasicTooltip,
}))
jest.mock('components/form/layout/layout.module.scss', () => ({}))

global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

it.each([false, true])(
  'opens and cancels the add taxon form (compact=%s)',
  async (compact) => {
    render(<AddTaxaListTaxonPopover compact={compact} taxaListId="1" />, {
      wrapper: AppMock,
    })
    const name = translate(STRING.ENTITY_ADD, {
      type: translate(STRING.ENTITY_TYPE_TAXON),
    })

    const trigger = screen.getByRole('button', { name })
    fireEvent.click(trigger)
    expect(
      await screen.findByRole('combobox', {
        name: translate(STRING.FIELD_LABEL_TAXON),
      })
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: translate(STRING.CANCEL) })
    )
    await waitFor(() => expect(trigger).toHaveFocus())
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  }
)
