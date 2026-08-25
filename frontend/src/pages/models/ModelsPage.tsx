import { BrainCircuit, BarChart3, Plus, Inbox } from 'lucide-react'
import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { formatPercent } from '@/utils/format'

interface RealModel {
  id: string
  rank: number
  name: string
  algorithm: string
  datasetName: string
  jobId: string
  problemType: string
  metrics: {
    accuracy?: number
    f1_score?: number
    precision?: number
    recall?: number
    r2_score?: number
    rmse?: number
  }
  latency_ms: number
  isWinner: boolean
  createdAt: string
}

function buildModels(): RealModel[] {
  const jobIds: string[] = JSON.parse(sessionStorage.getItem('autods_job_ids') ?? '[]')
  const datasetMap: Record<string, any> = JSON.parse(sessionStorage.getItem('autods_datasets') ?? '{}')
  const jobResults: Record<string, any> = JSON.parse(sessionStorage.getItem('autods_job_results') ?? '{}')

  const models: RealModel[] = []

  jobIds.forEach((jobId) => {
    const ds = datasetMap[jobId]
    const result = jobResults[jobId]
    if (!result?.is_complete) return

    const profile = result.execution_results?.data_profile
    const pipelineResults = result.execution_results?.pipeline_results
    const modelsList: any[] = pipelineResults?.models_trained ?? []
    const datasetName = ds?.name ?? profile?.dataset_name ?? 'Dataset'
    const problemType: string = profile?.problem_type ?? 'classification'
    const winnerName: string = pipelineResults?.winning_model ?? ''

    modelsList.forEach((m: any) => {
      models.push({
        id: `${jobId}-${m.name}`,
        rank: m.rank ?? 99,
        name: m.name,
        algorithm: m.name.replace(/([A-Z])/g, ' $1').trim(),
        datasetName,
        jobId,
        problemType,
        metrics: {
          accuracy:  m.accuracy,
          f1_score:  m.f1_score,
          precision: m.precision,
          recall:    m.recall,
          r2_score:  m.r2_score,
          rmse:      m.rmse,
        },
        latency_ms: m.latency_ms ?? 0,
        isWinner: m.name === winnerName,
        createdAt: ds?.createdAt ?? new Date().toISOString(),
      })
    })
  })

  // Sort: winner first, then by rank
  return models.sort((a, b) => {
    if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1
    return a.rank - b.rank
  })
}

export default function ModelsPage() {
  const [models, setModels] = useState<RealModel[]>([])
  const [loading, setLoading] = useState(true)

  // Poll until completed jobs exist
  useEffect(() => {
    const load = () => { setModels(buildModels()); setLoading(false) }
    load()
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader title="Models" description="Trained models from your analysis runs">
        <Button
          id="register-model-btn"
          variant="gradient"
          onClick={() => toast.info('Run an analysis on the Dashboard to train models.')}
        >
          <Plus className="h-4 w-4" />
          New Analysis
        </Button>
      </PageHeader>

      {/* Summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Models', value: models.length.toString(), color: 'text-foreground' },
          { label: 'Best Models', value: models.filter(m => m.isWinner).length.toString(), color: 'text-emerald-400' },
          { label: 'Classification', value: models.filter(m => m.problemType === 'classification').length.toString(), color: 'text-blue-400' },
          { label: 'Regression', value: models.filter(m => m.problemType === 'regression').length.toString(), color: 'text-violet-400' },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-lg border border-border bg-card p-4 text-center">
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
          {[1, 2].map(i => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-5 h-48 rounded-xl bg-neutral-900/30" />
            </Card>
          ))}
        </div>
      ) : models.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center space-y-3">
          <div className="p-4 rounded-full bg-neutral-800/50">
            <Inbox className="h-8 w-8 text-neutral-500" />
          </div>
          <p className="text-sm font-medium text-neutral-300">No trained models yet</p>
          <p className="text-xs text-neutral-500 max-w-xs">
            Complete an analysis on the Dashboard to train and compare models.
            All 3 trained models from each run will appear here.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
          {models.map((model) => (
            <Card key={model.id} className={`group ${model.isWinner ? 'border-emerald-800/60' : ''}`}>
              <CardContent className="p-5 space-y-4">
                {/* Header */}
                <div className="flex items-start gap-3">
                  <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${model.isWinner ? 'bg-emerald-500/15' : 'bg-emerald-500/10'}`}>
                    <BrainCircuit className={`h-5 w-5 ${model.isWinner ? 'text-emerald-300' : 'text-emerald-400'}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-sm">{model.name}</p>
                      <Badge variant="outline" className="text-[10px] font-mono">#{model.rank}</Badge>
                      {model.isWinner && (
                        <Badge variant="success">Best Model</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {model.datasetName} · {model.problemType}
                    </p>
                  </div>
                </div>

                {/* Metrics */}
                <div className="grid grid-cols-3 gap-2">
                  {model.metrics.accuracy !== undefined && (
                    <div className="rounded-lg bg-muted/50 p-2 text-center">
                      <p className="text-sm font-bold">{formatPercent(model.metrics.accuracy)}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {model.problemType === 'regression' ? 'R²' : 'Accuracy'}
                      </p>
                    </div>
                  )}
                  {model.metrics.f1_score !== undefined && (
                    <div className="rounded-lg bg-muted/50 p-2 text-center">
                      <p className="text-sm font-bold">{formatPercent(model.metrics.f1_score)}</p>
                      <p className="text-[10px] text-muted-foreground">F1 Score</p>
                    </div>
                  )}
                  {model.metrics.precision !== undefined && (
                    <div className="rounded-lg bg-muted/50 p-2 text-center">
                      <p className="text-sm font-bold">{formatPercent(model.metrics.precision)}</p>
                      <p className="text-[10px] text-muted-foreground">Precision</p>
                    </div>
                  )}
                  {model.metrics.recall !== undefined && (
                    <div className="rounded-lg bg-muted/50 p-2 text-center">
                      <p className="text-sm font-bold">{formatPercent(model.metrics.recall)}</p>
                      <p className="text-[10px] text-muted-foreground">Recall</p>
                    </div>
                  )}
                  {model.metrics.rmse !== undefined && (
                    <div className="rounded-lg bg-muted/50 p-2 text-center">
                      <p className="text-sm font-bold">{model.metrics.rmse.toFixed(4)}</p>
                      <p className="text-[10px] text-muted-foreground">RMSE</p>
                    </div>
                  )}
                  <div className="rounded-lg bg-muted/50 p-2 text-center">
                    <p className="text-sm font-bold">{model.latency_ms.toFixed(1)}ms</p>
                    <p className="text-[10px] text-muted-foreground">Latency</p>
                  </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between pt-3 border-t border-border">
                  <p className="text-xs text-muted-foreground font-mono text-[10px]">
                    job: {model.jobId.slice(0, 16)}…
                  </p>
                  <Button
                    id={`metrics-model-${model.id}`}
                    variant="outline"
                    size="sm"
                    onClick={() => toast.info('Open Dashboard → AI & ML Pipeline for full results.')}
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    Details
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
