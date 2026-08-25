import { Database, Upload, Eye, Trash2, FileText, Inbox } from 'lucide-react'
import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { formatBytes, formatDate, formatNumber } from '@/utils/format'

// ─── Types ────────────────────────────────────────────────────────────────────
interface RealDataset {
  id: string
  name: string
  storage_uri: string
  project_id: string
  // Derived from local analysis results stored in sessionStorage
  rowCount?: number
  columnCount?: number
  format?: string
  sizeBytes?: number
  problemType?: string
  status: 'completed' | 'running' | 'pending' | 'failed'
  createdAt: string
  tags: string[]
}

const FORMAT_COLORS: Record<string, string> = {
  csv:     'text-emerald-400',
  parquet: 'text-blue-400',
  json:    'text-amber-400',
  hdf5:    'text-violet-400',
  xlsx:    'text-green-400',
  xls:     'text-green-400',
}

function guessFormat(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? 'csv'
  return ext
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function DatasetsPage() {
  const [datasets, setDatasets] = useState<RealDataset[]>([])
  const [loading, setLoading] = useState(true)

  const buildDatasets = () => {
    try {
      // Read job IDs saved by Dashboard on each analysis start
      const jobIds: string[] = JSON.parse(
        sessionStorage.getItem('autods_job_ids') ?? '[]'
      )
      // Read dataset metadata saved alongside each job
      const datasetMap: Record<string, any> = JSON.parse(
        sessionStorage.getItem('autods_datasets') ?? '{}'
      )
      // Read cached job results for profile info
      const jobResults: Record<string, any> = JSON.parse(
        sessionStorage.getItem('autods_job_results') ?? '{}'
      )

      const built: RealDataset[] = jobIds
        .map((jobId) => {
          const ds = datasetMap[jobId]
          if (!ds) return null
          const result = jobResults[jobId]
          const profile = result?.execution_results?.data_profile
          const isComplete = result?.is_complete ?? false
          const hasError = !!result?.error_message

          return {
            id: ds.id ?? jobId,
            name: ds.name ?? 'Uploaded Dataset',
            storage_uri: ds.storage_uri ?? '',
            project_id: ds.project_id ?? jobId,
            rowCount:    profile?.row_count,
            columnCount: profile?.column_count,
            format:      guessFormat(ds.name ?? ''),
            problemType: profile?.problem_type,
            status:      hasError ? 'failed' : isComplete ? 'completed' : result ? 'running' : 'pending',
            createdAt:   ds.createdAt ?? new Date().toISOString(),
            tags:        profile
              ? [profile.problem_type ?? 'ml', 'uploaded'].filter(Boolean)
              : ['uploaded'],
          } as RealDataset
        })
        .filter(Boolean) as RealDataset[]

      setDatasets(built)
    } catch {
      setDatasets([])
    } finally {
      setLoading(false)
    }
  }

  // Also poll to refresh status when jobs finish
  useEffect(() => {
    buildDatasets()

    const pollStatuses = async () => {
      const jobIds: string[] = JSON.parse(
        sessionStorage.getItem('autods_job_ids') ?? '[]'
      )
      if (jobIds.length === 0) return

      const existing: Record<string, any> = JSON.parse(
        sessionStorage.getItem('autods_job_results') ?? '{}'
      )

      // Only poll jobs that aren't done yet
      const pending = jobIds.filter(id => {
        const r = existing[id]
        return !r || (!r.is_complete && !r.error_message)
      })
      if (pending.length === 0) return

      const fetches = await Promise.allSettled(
        pending.map(id => fetch(`/api/v1/analyze/${id}/status`).then(r => r.json()))
      )
      fetches.forEach((res, i) => {
        if (res.status === 'fulfilled' && !res.value?.detail) {
          existing[pending[i]] = res.value
        }
      })
      sessionStorage.setItem('autods_job_results', JSON.stringify(existing))
      buildDatasets()
    }

    pollStatuses()
    const t = setInterval(pollStatuses, 5000)
    return () => clearInterval(t)
  }, [])

  const totalStorage = datasets.reduce((a, d) => a + (d.sizeBytes ?? 0), 0)
  const totalRows    = datasets.reduce((a, d) => a + (d.rowCount ?? 0), 0)
  const formats      = new Set(datasets.map(d => d.format).filter(Boolean)).size

  const handleDelete = (id: string) => {
    // Remove from sessionStorage
    const jobIds: string[] = JSON.parse(sessionStorage.getItem('autods_job_ids') ?? '[]')
    const newIds = jobIds.filter(j => {
      const ds = JSON.parse(sessionStorage.getItem('autods_datasets') ?? '{}')[j]
      return ds?.id !== id && j !== id
    })
    sessionStorage.setItem('autods_job_ids', JSON.stringify(newIds))
    setDatasets(prev => prev.filter(d => d.id !== id))
    toast.success('Dataset removed from view.')
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Datasets" description="Datasets uploaded and analysed in this session">
        <Button
          id="upload-dataset-btn"
          variant="gradient"
          onClick={() => toast.info('Use the Dashboard to upload a new dataset.')}
        >
          <Upload className="h-4 w-4" />
          Upload Dataset
        </Button>
      </PageHeader>

      {/* Summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Datasets', value: datasets.length.toString() },
          { label: 'Total Storage',  value: totalStorage > 0 ? formatBytes(totalStorage) : '—' },
          { label: 'Total Rows',     value: totalRows > 0 ? formatNumber(totalRows) : '—' },
          { label: 'Formats',        value: formats > 0 ? formats.toString() : '—' },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-lg border border-border bg-card p-4 text-center">
            <p className="text-2xl font-bold text-foreground">{value}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Dataset grid */}
      {loading ? (
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
          {[1, 2].map(i => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-5 h-48 rounded-xl bg-neutral-900/30" />
            </Card>
          ))}
        </div>
      ) : datasets.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center space-y-3">
          <div className="p-4 rounded-full bg-neutral-800/50">
            <Inbox className="h-8 w-8 text-neutral-500" />
          </div>
          <p className="text-sm font-medium text-neutral-300">No datasets uploaded yet</p>
          <p className="text-xs text-neutral-500 max-w-xs">
            Go to the Dashboard, upload a CSV / Excel / Parquet file, and run an
            analysis. Your datasets will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
          {datasets.map(dataset => (
            <Card key={dataset.id} className="group">
              <CardContent className="p-5">
                <div className="flex items-start gap-3 mb-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10">
                    <Database className="h-5 w-5 text-violet-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm truncate">{dataset.name}</p>
                      <Badge
                        variant={
                          dataset.status === 'completed' ? 'success'     :
                          dataset.status === 'running'   ? 'running'     :
                          dataset.status === 'failed'    ? 'destructive' : 'warning'
                        }
                      >
                        {dataset.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {dataset.problemType
                        ? `${dataset.problemType} task`
                        : 'Analysing…'}
                    </p>
                  </div>
                </div>

                {/* Stats */}
                <div className="grid grid-cols-3 gap-2 py-3 border-y border-border text-center">
                  <div>
                    <p className="text-sm font-semibold">
                      {dataset.rowCount ? formatNumber(dataset.rowCount) : '—'}
                    </p>
                    <p className="text-xs text-muted-foreground">rows</p>
                  </div>
                  <div>
                    <p className="text-sm font-semibold">{dataset.columnCount ?? '—'}</p>
                    <p className="text-xs text-muted-foreground">columns</p>
                  </div>
                  <div>
                    <p className={`text-sm font-semibold uppercase ${FORMAT_COLORS[dataset.format ?? ''] ?? 'text-foreground'}`}>
                      {dataset.format?.toUpperCase() ?? '—'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {dataset.sizeBytes ? formatBytes(dataset.sizeBytes) : 'uploaded'}
                    </p>
                  </div>
                </div>

                {/* Tags */}
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {dataset.tags.map(tag => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-secondary text-secondary-foreground"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between mt-4 pt-3 border-t border-border">
                  <p className="text-xs text-muted-foreground">
                    {dataset.createdAt ? `Created ${formatDate(dataset.createdAt)}` : 'Just uploaded'}
                  </p>
                  <div className="flex gap-1">
                    <Button
                      id={`view-dataset-${dataset.id}`}
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => toast.info('Open the Dashboard to view full analysis results.')}
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      id={`schema-dataset-${dataset.id}`}
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => toast.info('Schema view coming soon.')}
                    >
                      <FileText className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      id={`delete-dataset-${dataset.id}`}
                      variant="ghost"
                      size="icon-sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => handleDelete(dataset.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
