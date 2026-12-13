import { Columns3CogIcon } from 'lucide-react'
import {
  BasicTooltip,
  Button,
  Checkbox,
  Popover,
  TableSortSettings,
} from 'nova-ui-kit'
import { STRING, translate } from 'utils/language'
import { isShownBySort } from 'utils/useColumnSettings'

interface ColumnSettingsProps {
  columns: { id: string; name: string; sortField?: string }[]
  columnSettings: { [id: string]: boolean }
  onColumnSettingsChange: (columnSettings: { [id: string]: boolean }) => void
  // The sort the user picked. A hidden column the list is sorted by is shown
  // checked and locked, with a note, because the table draws it anyway.
  sort?: TableSortSettings
}

export const ColumnSettings = ({
  columns,
  columnSettings,
  onColumnSettingsChange,
  sort,
}: ColumnSettingsProps) => (
  <Popover.Root>
    <BasicTooltip asChild content={translate(STRING.TABLE_COLUMNS)}>
      <Popover.Trigger asChild>
        <Button
          aria-label={translate(STRING.TABLE_COLUMNS)}
          className="shrink-0"
          size="icon"
          variant="outline"
        >
          <Columns3CogIcon className="w-4 h-4" />
        </Button>
      </Popover.Trigger>
    </BasicTooltip>
    <Popover.Content className="grid gap-4" align="end" side="bottom">
      <span className="body-base font-semibold text-muted-foreground">
        {translate(STRING.TABLE_COLUMNS)}
      </span>
      <div className="grid gap-2">
        {columns.map((column) => {
          if (!column.name.length) {
            return null
          }

          if (isShownBySort(column, columnSettings, sort)) {
            return (
              <Checkbox
                key={column.id}
                checked
                disabled
                id={column.id}
                label={translate(STRING.TABLE_COLUMN_SHOWN_FOR_SORT, {
                  name: column.name,
                })}
              />
            )
          }

          return (
            <Checkbox
              key={column.id}
              checked={columnSettings[column.id]}
              id={column.id}
              label={column.name}
              onCheckedChange={(checked) => {
                onColumnSettingsChange({
                  ...columnSettings,
                  [column.id]: checked,
                })
              }}
            />
          )
        })}
      </div>
    </Popover.Content>
  </Popover.Root>
)
