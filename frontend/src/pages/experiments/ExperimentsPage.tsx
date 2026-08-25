import { FlaskConical, Plus, TrendingUp, Clock, Inbox } from 'lucide-react'
import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { formatPercent } from '@/utils/format'

interface RealExperiment {
  id: string
  name: string
  description: string
  status: 'completed' | 'running' | 'failed' | 'pending'
  datasetName: string
  jobId: string
  problemType: string
  modelsCount: number
  winningModel: string
  bestAccuracy?: number
  bestF1?: number
  progress: number
  errorMessage?: string
  startedAt: string
  duration?: number
  tags: string[]
}

const NODE_ORDER = [
  'planner_node','analyzer_node','cleaning_node','eda_node',
  'problem_detection_node','feature_node','model_select_node','train_node','report_node',
]

function calcProgress(currentNode: string | null, done: boolean, err: boolean): number {
  if (err) return 0
  if (done) return 100
  if (!currentNode) return 5
  const idx = NODE_ORDER.indexOf(currentNode)
  return Math.max(5, Math.round(((idx + 1) / NODE_ORDER.length) * 100))
}

function buildExperiments(): RealExperiment[] {
  const jobIds: string[] = JSON.parse(sessionStorage.getItem('autods_job_ids') ?? '[]')
  const datasetMap: Record<string, any> = JSON.parse(sessionStorage.getItem('autods_datasets') ?? '{}')
  const jobResults: Record<string, any> = JSON.parse(sessionStorage.getItem('autods_job_results') ?? '{}')

  return jobIds.map((jobId) => {
    const ds = datasetMap[jobId]
    const result = jobResults[jobId]
    const profile = result?.execution_results?.data_profile
    const pipelineResults = result?.execution_results?.pipeline_results
    const modelsList: any[] = pipelineResults?.models_trained ?? []
    const isDone: boolean = result?.is_complete ?? false
    const err: string | null = result?.error_message ?? null
    const currentNode: string | null = result?.current_node ?? null
    const datasetName = ds?.name ?? profile?.dataset_name ?? 'Dataset'
    const problemType: string = profile?.problem_type ?? 'classification'
    const winningModel: string = pipelineResults?.winning_model ?? ''
    const bestModel = modelsList.find(m => m.name === winningModel) ?? modelsList[0]

    let status: RealExperiment['status'] = 'running'
    if (err) status = 'failed'
    else if (isDone) status = 'completed'
    else if (!result) status = 'pending'

    const startedAt = ds?.createdAt ?? new Date().toISOString()
    const completedAt = isDone ? new Date().toISOString() : null
    const duration = isDone && startedAt
      ? Math.round((new Date(completedAt!).getTime() - new Date(startedAt).getTime()) / 1000)
      : undefined

    return {
      id: jobId,
      name: `Auto-ML · ${datasetName}`,
      description: `Automated pipeline: data profiling → feature engineering → model selection → ${modelsList.length || 3} models trained.`,
      status,
      datasetName,
      jobId,
      problemType,
      modelsCount: modelsList.length,
      winningModel,
      bestAccuracy: bestModel?.accuracy,
      bestF1:       bestModel?.f1_score,
      progress:     calcProgress(currentNode, isDone, !!err),
      errorMessage: err ?? undefined,
      startedAt,
      duration,
      tags: [problemType, datasetName.split('.')[0].toLowerCase().replace(/\s+/g, '-'), 'auto-ml'].filter(Boolean),
    }
  })
}

function MetricPill({ label, value }: { label: string; value?: number }) {
  if (value === undefined) return null
  return (
    <div className="flex flex-col items-center rounded-lg bg-muted/50 px-3 py-2">
      <p className="text-xs font-bold text-foreground">{formatPercent(value)}</p>
      <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{label}</p>
    </div>
  )
}

export default function ExperimentsPage() {
  const [experiments, setExperiments] = useState<RealExperiment[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const load = () => { setExperiments(buildExperiments()); setLoading(false) }
    load()
    const t = setInterval(load, 3000)
    return () => clearInterval(t)
  }, [])

  const counts = {
    total:     experiments.length,
    completed: experiments.filter(e => e.status === 'completed').length,
    running:   experiments.filter(e => e.status === 'running').length,
    failed:    experiments.filter(e => e.status === 'failed').length,
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Experiments" description="Track and compare your model training runs">
        <Button
          id="new-experiment-btn"
          variant="gradient"
          onClick={() => toast.info('Upload a dataset on the Dashboard to start a new experiment.')}
        >
          <Plus className="h-4 w-4" />
          New Experiment
        </Button>
      </PageHeader>

      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Runs',  value: counts.total,     color: 'text-foreground' },
          { label: 'Completed',   value: counts.completed,  color: 'text-emerald-400' },
          { label: 'Running',     value: counts.running,    color: 'text-blue-400' },
          { label: 'Failed',      value: counts.failed,     color: 'text-red-400' },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-lg border border-border bg-card p-4 text-center">
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map(i => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-5 h-40 rounded-xl bg-neutral-900/30" />
            </Card>
          ))}
        </div>
      ) : experiments.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center space-y-3">
          <div className="p-4 rounded-full bg-neutral-800/50">
            <Inbox className="h-8 w-8 text-neutral-500" />
          </div>
          <p className="text-sm font-medium text-neutral-300">No experiments yet</p>
          <p className="text-xs text-neutral-500 max-w-xs">
            Each time you upload a dataset and run analysis on the Dashboard,
            an experiment is automatically tracked here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {experiments.map((exp) => (
            <Card key={exp.id}>
              <CardContent className="p-5">
                <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10">
                    <FlaskConical className="h-5 w-5 text-amber-400" />
                  </div>

                  <div className="flex-1 min-w-0 space-y-3">
                    {/* Title row */}
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-sm">{exp.name}</h3>
                      <Badge variant={
                        exp.status === 'completed' ? 'success' :
                        exp.status === 'running'   ? 'running' :
                        exp.status === 'failed'    ? 'destructive' : 'warning'
                      }>
                        {exp.status}
                      </Badge>
                      <Badge variant="secondary">{exp.problemType}</Badge>
                      {exp.winningModel && (
                        <Badge variant="outline" className="text-[10px]">{exp.winningModel}</Badge>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground">{exp.description}</p>

                    {/* Error */}
                    {exp.errorMessage && (
                      <p className="text-xs text-red-400 bg-red-950/30 border border-red-900/40 rounded-md px-3 py-2">
                        ⚠ {exp.errorMessage}
                      </p>
                    )}

                    {/* Running progress */}
                    {exp.status === 'running' && (
                      <div>
                        <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
                          <span>Training in progress…</span>
                          <span>{exp.progress}%</span>
                        </div>
                        <Progress value={exp.progress} className="h-1.5" />
                      </div>
                    )}

                    {/* Metrics (only when done) */}
                    {exp.status === 'completed' && (exp.bestAccuracy !== undefined || exp.bestF1 !== undefined) && (
                      <div className="flex flex-wrap gap-2">
                        <MetricPill
                          label={exp.problemType === 'regression' ? 'R²' : 'Accuracy'}
                          value={exp.bestAccuracy}
                        />
                        <MetricPill label="F1 Score" value={exp.bestF1} />
                        {exp.modelsCount > 0 && (
                          <div className="flex flex-col items-center rounded-lg bg-muted/50 px-3 py-2">
                            <p className="text-xs font-bold text-foreground">{exp.modelsCount}</p>
                            <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Models</p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Tags */}
                    <div className="flex flex-wrap gap-1.5">
                      {exp.tags.map(t => (
                        <span key={t} className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-secondary text-secondary-foreground">
                          {t}
                        </span>
                      ))}
                    </div>

                    {/* Footer */}
                    <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-border text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        Started {new Date(exp.startedAt).toLocaleString()}
                      </span>
                      <span className="flex items-center gap-1">
                        <TrendingUp className="h-3 w-3" />
                        {exp.datasetName}
                      </span>
                      {exp.duration !== undefined && (
                        <span>Duration: {exp.duration < 60 ? `${exp.duration}s` : `${Math.round(exp.duration / 60)}m`}</span>
                      )}
                    </div>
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
