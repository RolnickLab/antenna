import { TableColumn, TableSortSettings } from 'nova-ui-kit'
import { useUserPreferences } from './userPreferences/userPreferencesContext'

/**
 * Returns the columns a table should draw: the ones the user enabled in "Table
 * columns", plus the column the list is sorted by. Without this, sorting by a
 * hidden column (for example from a shared URL or the sort dropdown) reorders the
 * rows but hides the values that explain the order. The saved column preferences
 * are not changed, so clearing the sort restores the user's own selection.
 *
 * Pass only a sort the user chose. A page's default sort should not override a
 * column the user hid on purpose.
 */
export const getVisibleColumns = <T,>(
  columns: TableColumn<T>[],
  columnSettings: { [columnKey: string]: boolean },
  sort?: TableSortSettings,
  alwaysVisible: string[] = []
) =>
  columns.filter(
    (column) =>
      alwaysVisible.includes(column.id) ||
      !!columnSettings[column.id] ||
      (!!sort && !!column.sortField && column.sortField === sort.field)
  )

export const useColumnSettings = (
  tableKey: string,
  defaultSettings: { [columnKey: string]: boolean }
) => {
  const { userPreferences, setUserPreferences } = useUserPreferences()

  return {
    // Merge persisted choices over the defaults so a column added after a user last
    // customized this table (whose key is absent from their saved settings) still
    // picks up its default visibility instead of being silently dropped.
    columnSettings: {
      ...defaultSettings,
      ...userPreferences.columnSettings?.[tableKey],
    },
    setColumnSettings: (settings: { [columnKey: string]: boolean }) => {
      setUserPreferences({
        ...userPreferences,
        columnSettings: {
          ...(userPreferences.columnSettings ?? {}),
          [tableKey]: settings,
        },
      })
    },
  }
}
