import { TableColumn } from 'nova-ui-kit'
import { getVisibleColumns } from 'utils/useColumnSettings'

const column = (id: string, sortField?: string): TableColumn<unknown> => ({
  id,
  name: id,
  sortField,
  renderCell: () => null as unknown as JSX.Element,
})

const columns = [
  column('id', 'id'),
  column('label-agreement', 'label_agreement'),
  column('movement', 'path_length'),
  column('actions'),
]

const ids = (visible: TableColumn<unknown>[]) => visible.map((c) => c.id)

describe('getVisibleColumns', () => {
  const settings = { id: true, 'label-agreement': false, movement: false }

  it('shows only the columns enabled in the saved settings when not sorted', () => {
    expect(ids(getVisibleColumns(columns, settings))).toEqual(['id'])
  })

  it('shows a hidden column while the list is sorted by its field', () => {
    expect(
      ids(
        getVisibleColumns(columns, settings, {
          field: 'path_length',
          order: 'desc',
        })
      )
    ).toEqual(['id', 'movement'])
  })

  it('does not show a hidden column for a sort on another field', () => {
    expect(
      ids(getVisibleColumns(columns, settings, { field: 'id', order: 'asc' }))
    ).toEqual(['id'])
  })

  it('keeps columns listed as always visible', () => {
    expect(
      ids(getVisibleColumns(columns, settings, undefined, ['actions']))
    ).toEqual(['id', 'actions'])
  })
})
