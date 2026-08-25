import { Bot, RefreshCw, Plus, Inbox } from 'lucide-react'
import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'

// ─── Types ────────────────────────────────────────────────────────────────────
type AgentStatus = 'running' | 'completed' | 'pending' | 'failed' | 'idle'

interface PipelineAgent {
  id: string
  name: string
  status: AgentStatus
  progress: number
  currentNode: string | null
  errorMessage: string | null
}

const NODE_LABELS: Record<string, string> = {
  planner_node:           'Planning Workflow',
  analyzer_node:          'Profiling Dataset',
  cleaning_node:          'Cleaning Data',
  eda_node:               'EDA & Visualization',
  problem_detection_node: 'Detecting ML Problem',
  feature_node:           'Feature Engineering',
  model_select_node:      'Model Selection',
  train_node:             'Model Training',
  report_node:            'Generating Report',
}

const PIPELINE_NODES = Object.keys(NODE_LABELS)

function calcProgress(node: string | null, done: boolean): number {
  if (done) return 100
  if (!node) return 5
  const idx = PIPELINE_NODES.indexOf(node)
  return Math.max(5, Math.round(((idx + 1) / PIPELINE_NODES.length) * 100))
}

function jobToAgent(id: string, job: any): PipelineAgent {
  const done: boolean = job.is_complete ?? false
  const err: string | null = job.error_message ?? null
  const node: string | null = job.current_node ?? null
  const datasetName: string =
    job.execution_results?.data_profile?.dataset_name ?? 'Dataset'

  let status: AgentStatus = 'running'
  if (err)  status = 'failed'
  else if (done) status = 'completed'
  else if (!node) status = 'pending'

  return { id, name: `Pipeline — ${datasetName}`, status, progress: calcProgress(node, done), currentNode: node, errorMessage: err }
}

function statusVariant(s: AgentStatus) {
  if (s === 'running')   return 'running'
  if (s === 'completed') return 'success'
  if (s === 'failed')    return 'destructive'
  if (s === 'pending')   return 'warning'
  return 'secondary'
}

const STATUS_COLOR: Record<AgentStatus, string> = {
  running:   'text-blue-400',
  completed: 'text-emerald-400',
  pending:   'text-amber-400',
  failed:    'text-red-400',
  idle:      'text-neutral-400',
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function AgentsPage() {
  const [agents, setAgents] = useState<PipelineAgent[]>([])
  const [loading, setLoading] = useState(true)

  const fetchAgents = async () => {
    try {
      // Job IDs are saved to sessionStorage by the Dashboard whenever an
      // analysis is triggered, so we can list them here without a separate
      // "list all jobs" backend endpoint.
      const ids: string[] = JSON.parse(
        sessionStorage.getItem('autods_job_ids') ?? '[]'
      )
      if (ids.length === 0) { setAgents([]); setLoading(false); return }

      const results = await Promise.allSettled(
        ids.map(id => fetch(`/api/v1/analyze/${id}/status`).then(r => r.json()))
      )

      const live: PipelineAgent[] = []
      results.forEach((r, i) => {
        if (r.status === 'fulfilled' && !r.value?.detail) {
          live.push(jobToAgent(ids[i], r.value))
        }
      })
      setAgents(live)
    } catch { /* no jobs yet */ } finally { setLoading(false) }
  }

  useEffect(() => {
    fetchAgents()
    const t = setInterval(fetchAgents, 3000)
    return () => clearInterval(t)
  }, [])

  const counts = [
    { label: 'Running',   count: agents.filter(a => a.status === 'running').length,   color: 'text-blue-400' },
    { label: 'Completed', count: agents.filter(a => a.status === 'completed').length, color: 'text-emerald-400' },
    { label: 'Pending',   count: agents.filter(a => a.status === 'pending').length,   color: 'text-amber-400' },
    { label: 'Failed',    count: agents.filter(a => a.status === 'failed').length,    color: 'text-red-400' },
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Agents" description="Live pipeline runs launched from the Dashboard">
        <Button variant="outline" size="sm" onClick={() => { setLoading(true); fetchAgents(); toast.success('Refreshed.') }}>
          <RefreshCw className="h-4 w-4 mr-1" /> Refresh
        </Button>
        <Button id="new-agent-btn" variant="gradient" onClick={() => toast.info('Go to Dashboard to start a new analysis.')}>
          <Plus className="h-4 w-4" /> New Analysis
        </Button>
      </PageHeader>

      {/* Summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {counts.map(({ label, count, color }) => (
          <div key={label} className="rounded-lg border border-border bg-card p-4 text-center">
            <p className={`text-2xl font-bold ${color}`}>{count}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Cards */}
      {loading ? (
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
          {[1,2,3].map(i => <Card key={i} className="animate-pulse"><CardContent className="p-5 h-40 rounded-xl bg-neutral-900/30" /></Card>)}
        </div>
      ) : agents.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center space-y-3">
          <div className="p-4 rounded-full bg-neutral-800/50">
            <Inbox className="h-8 w-8 text-neutral-500" />
          </div>
          <p className="text-sm font-medium text-neutral-300">No pipeline runs yet</p>
          <p className="text-xs text-neutral-500 max-w-xs">
            Upload a dataset on the Dashboard to start an autonomous analysis.
            Each run will appear here as a live agent.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
          {agents.map(agent => (
            <Card key={agent.id} className="flex flex-col">
              <CardContent className="p-5 flex flex-col gap-4 flex-1">
                {/* Header */}
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10">
                    <Bot className="h-5 w-5 text-blue-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm truncate">{agent.name}</p>
                      <Badge variant={statusVariant(agent.status)} className="shrink-0 capitalize">
                        {agent.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {agent.currentNode ? NODE_LABELS[agent.currentNode] ?? agent.currentNode : 'ML Pipeline'}
                    </p>
                  </div>
                </div>

                {/* Error */}
                {agent.errorMessage && (
                  <p className="text-xs text-red-400 bg-red-950/30 border border-red-900/40 rounded-md px-3 py-2 leading-relaxed">
                    ⚠ {agent.errorMessage}
                  </p>
                )}

                {/* Progress */}
                {(agent.status === 'running' || agent.status === 'completed') && (
                  <div>
                    <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
                      <span>{agent.status === 'completed' ? 'Complete' : 'In progress'}</span>
                      <span>{agent.progress}%</span>
                    </div>
                    <Progress
                      value={agent.progress}
                      className={`h-1.5 ${agent.status === 'completed' ? '[&>div]:bg-emerald-500' : ''}`}
                    />
                  </div>
                )}

                {/* Footer */}
                <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border mt-auto">
                  <span className="font-mono text-[10px] text-neutral-600 truncate max-w-[65%]">
                    {agent.id.slice(0, 20)}…
                  </span>
                  <span className={`font-medium ${STATUS_COLOR[agent.status]}`}>
                    {agent.status === 'completed' ? '✓ Done' :
                     agent.status === 'failed'    ? '✗ Failed' :
                     agent.status === 'running'   ? '⟳ Active' : '⏳ Waiting'}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
