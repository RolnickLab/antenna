import { TableColumn } from 'nova-ui-kit'
import { getVisibleColumns, isShownBySort } from 'utils/useColumnSettings'

const column = (
  id: string,
  sortField?: string,
  name = id
): TableColumn<unknown> => ({
  id,
  name,
  sortField,
  renderCell: () => null as unknown as JSX.Element,
})

// The actions column has no name, so "Table columns" has no checkbox for it.
const columns = [
  column('id', 'id'),
  column('score', 'determination_score'),
  column('detections', 'detections_count'),
  column('actions', undefined, ''),
]

const ids = (visible: TableColumn<unknown>[]) => visible.map((c) => c.id)

describe('getVisibleColumns', () => {
  const settings = { id: true, score: false, detections: false }

  it('shows the enabled columns and the unnamed columns when not sorted', () => {
    expect(ids(getVisibleColumns(columns, settings))).toEqual(['id', 'actions'])
  })

  it('shows a hidden column while the list is sorted by its field', () => {
    expect(
      ids(
        getVisibleColumns(columns, settings, {
          field: 'detections_count',
          order: 'desc',
        })
      )
    ).toEqual(['id', 'detections', 'actions'])
  })

  it('does not show a hidden column for a sort on another field', () => {
    expect(
      ids(getVisibleColumns(columns, settings, { field: 'id', order: 'asc' }))
    ).toEqual(['id', 'actions'])
  })
})

describe('isShownBySort', () => {
  const sort = { field: 'detections_count', order: 'desc' as const }

  it('is true only for a hidden column the list is sorted by', () => {
    expect(isShownBySort(columns[2], { detections: false }, sort)).toBe(true)
    expect(isShownBySort(columns[2], { detections: true }, sort)).toBe(false)
    expect(isShownBySort(columns[1], { score: false }, sort)).toBe(false)
    expect(isShownBySort(columns[2], { detections: false })).toBe(false)
  })
})
