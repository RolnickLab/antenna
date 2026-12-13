import type { TableColumn, TableSortSettings } from 'nova-ui-kit'
import { useUserPreferences } from './userPreferences/userPreferencesContext'

type ColumnSettingsValues = { [columnKey: string]: boolean }

/**
 * True when the user hid a column in "Table columns" but the list is sorted by
 * it, so the table shows it anyway. The "Table columns" popover uses this to
 * mark the column, so the checkbox matches what is on screen.
 */
export const isShownBySort = (
  column: { id: string; sortField?: string },
  columnSettings: ColumnSettingsValues,
  sort?: TableSortSettings
) =>
  !columnSettings[column.id] &&
  !!sort &&
  !!column.sortField &&
  column.sortField === sort.field

/**
 * Returns the columns a table should draw: the ones the user enabled in "Table
 * columns", plus the column the list is sorted by. Without this, sorting by a
 * hidden column (for example from a shared URL or the sort dropdown) reorders the
 * rows but hides the values that explain the order. The saved column preferences
 * are not changed, so clearing the sort restores the user's own selection.
 *
 * Columns without a name, such as row actions, are always drawn. They have no
 * checkbox in "Table columns", so the user cannot hide them.
 *
 * Pass only a sort the user chose. A page's default sort should not override a
 * column the user hid on purpose.
 */
export const getVisibleColumns = <T,>(
  columns: TableColumn<T>[],
  columnSettings: ColumnSettingsValues,
  sort?: TableSortSettings
) =>
  columns.filter(
    (column) =>
      !column.name.length ||
      !!columnSettings[column.id] ||
      isShownBySort(column, columnSettings, sort)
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
