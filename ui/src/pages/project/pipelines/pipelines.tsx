import { usePipelines } from 'data-services/hooks/pipelines/usePipelines'
import { useProjectDetails } from 'data-services/hooks/projects/useProjectDetails'
import {
  ColumnSettings,
  PageHeader,
  PaginationBar,
  Table,
  TableSortSettings,
} from 'nova-ui-kit'
import { PipelineDetailsDialog } from 'pages/pipeline-details/pipeline-details-dialog'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { STRING, translate } from 'utils/language'
import { getVisibleColumns, useColumnSettings } from 'utils/useColumnSettings'
import { usePagination } from 'utils/usePagination'
import { columns } from './pipelines-columns'

export const Pipelines = () => {
  const { projectId, id } = useParams()
  const { columnSettings, setColumnSettings } = useColumnSettings('pipelines', {
    id: true,
    name: true,
    default: true,
    description: true,
  })
  const [sort, setSort] = useState<TableSortSettings | undefined>({
    field: 'id',
    order: 'asc',
  })
  const { pagination, setPage } = usePagination()
  const { project } = useProjectDetails(projectId as string, true)
  const { pipelines, total, isLoading, isFetching, error } = usePipelines({
    projectId,
    pagination,
    sort,
  })

  return (
    <>
      <PageHeader
        title={translate(STRING.NAV_ITEM_PIPELINES)}
        subTitle={translate(STRING.RESULTS, {
          total,
        })}
        isLoading={isLoading}
        isFetching={isFetching}
        tooltip={translate(STRING.TOOLTIP_PIPELINE)}
      >
        <ColumnSettings
          columns={columns(projectId as string)}
          columnSettings={columnSettings}
          onColumnSettingsChange={setColumnSettings}
        />
      </PageHeader>
      <Table
        columns={getVisibleColumns(
          columns(
            projectId as string,
            project?.settings.defaultProcessingPipeline?.id
          ),
          columnSettings,
          sort
        )}
        error={error}
        isLoading={isLoading}
        items={pipelines}
        onSortSettingsChange={setSort}
        sortable
        sortSettings={sort}
      />
      {pipelines?.length ? (
        <PaginationBar
          compact
          pagination={pagination}
          setPage={setPage}
          total={total}
        />
      ) : null}
      {id ? <PipelineDetailsDialog id={id} /> : null}
    </>
  )
}
