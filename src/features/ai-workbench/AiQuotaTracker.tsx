import * as React from 'react'
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import type { AiTool } from '@/db/types'
import { useData } from '@/store/DataContext'
import { formatCooldownCountdown, getNextMidnightTimestamp } from './tokenUtils'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'

interface AiQuotaTrackerProps {
  tools: AiTool[]
}

export function AiQuotaTracker({ tools }: AiQuotaTrackerProps) {
  const { toast } = useToast()
  const { createAiTool, deleteAiTool, setAiToolStatus, startAiToolCooldown } = useData()
  const [now, setNow] = React.useState(() => Date.now())
  const [adding, setAdding] = React.useState(false)
  const [newName, setNewName] = React.useState('')
  const [newNote, setNewNote] = React.useState('')
  const expiringIdsRef = React.useRef<Set<string>>(new Set())

  React.useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now())
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  // Automatically flip expired cooldown tools back to Ready in IndexedDB
  React.useEffect(() => {
    for (const tool of tools) {
      if (
        tool.status === 'cooldown' &&
        tool.cooldownUntil !== null &&
        now >= tool.cooldownUntil &&
        !expiringIdsRef.current.has(tool.id)
      ) {
        expiringIdsRef.current.add(tool.id)
        void setAiToolStatus(tool.id, 'ready').finally(() => {
          expiringIdsRef.current.delete(tool.id)
        })
      }
    }
  }, [tools, now, setAiToolStatus])

  const sortedTools = React.useMemo(
    () => [...tools].sort((a, b) => a.createdAt - b.createdAt),
    [tools],
  )

  const handleAddTool = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    const created = await createAiTool({ name: newName, note: newNote })
    setNewName('')
    setNewNote('')
    setAdding(false)
    toast({ title: `Đã thêm ${created.name}`, variant: 'success' })
  }

  const handleStartCooldown = async (tool: AiTool, preset: '3h' | '5h' | 'midnight') => {
    const current = Date.now()
    const target =
      preset === '3h'
        ? current + 3 * 3_600_000
        : preset === '5h'
          ? current + 5 * 3_600_000
          : getNextMidnightTimestamp(new Date(current))
    const label = preset === 'midnight' ? 'Reset 00:00' : preset

    setNow(current)
    await startAiToolCooldown(tool.id, target, label)
    toast({
      title: `${tool.name} bắt đầu hồi quota (${label})`,
      description: `Tự động chuyển Ready lúc ${new Date(target).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      })}.`,
    })
  }

  const handleDelete = async (tool: AiTool) => {
    await deleteAiTool(tool.id)
    toast({ title: `Đã xóa ${tool.name}` })
  }

  return (
    <Card>
      <CardHeader className="pb-3 flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2">
          <Bot className="size-4 text-muted-foreground" />
          <CardTitle className="text-sm">AI Quota &amp; Cooldown Tracker</CardTitle>
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setAdding((prev) => !prev)}
          className="h-7 gap-1 px-2.5 text-xs"
        >
          <Plus className="size-3.5" />
          Thêm AI
        </Button>
      </CardHeader>

      <CardContent className="space-y-3">
        {adding && (
          <form
            onSubmit={handleAddTool}
            className="space-y-2 rounded-lg border border-border bg-muted/25 p-3"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Tên công cụ (vd: DeepSeek, Cursor)"
                className="h-8 text-xs"
                autoFocus
                required
              />
              <Input
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="Ghi chú gói / model (tùy chọn)"
                className="h-8 text-xs"
              />
            </div>
            <div className="flex justify-end gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setAdding(false)}
                className="h-7 text-xs"
              >
                Hủy
              </Button>
              <Button type="submit" size="sm" disabled={!newName.trim()} className="h-7 text-xs">
                Lưu công cụ
              </Button>
            </div>
          </form>
        )}

        {sortedTools.length > 0 ? (
          <div className="space-y-2.5">
            {sortedTools.map((tool) => {
              const isCooldown =
                tool.status === 'cooldown' &&
                tool.cooldownUntil !== null &&
                tool.cooldownUntil > now
              const remainingMs = isCooldown && tool.cooldownUntil ? tool.cooldownUntil - now : 0

              return (
                <div
                  key={tool.id}
                  data-testid={`ai-tool-card-${tool.name.toLowerCase().replace(/\s+/g, '-')}`}
                  data-status={isCooldown ? 'cooldown' : tool.status}
                  className={cn(
                    'rounded-xl border p-3.5 transition-colors space-y-3',
                    isCooldown
                      ? 'border-amber-500/35 bg-amber-500/[0.04]'
                      : tool.status === 'low'
                        ? 'border-amber-500/25 bg-card'
                        : 'border-border bg-background/60',
                  )}
                >
                  {/* Top Row: Name + Status + Delete */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'size-2 rounded-full shrink-0',
                            isCooldown
                              ? 'bg-amber-500 animate-pulse'
                              : tool.status === 'low'
                                ? 'bg-yellow-500'
                                : 'bg-emerald-500',
                          )}
                        />
                        <h3 className="text-sm font-semibold truncate">{tool.name}</h3>
                        {isCooldown ? (
                          <Badge
                            variant="outline"
                            className="border-amber-500/40 bg-amber-500/15 font-mono text-[10px] uppercase text-amber-600 dark:text-amber-300"
                          >
                            COOLDOWN
                          </Badge>
                        ) : tool.status === 'low' ? (
                          <Badge
                            variant="outline"
                            className="border-yellow-500/40 bg-yellow-500/15 font-mono text-[10px] uppercase text-yellow-700 dark:text-yellow-300"
                          >
                            LOW QUOTA
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/35 bg-emerald-500/10 font-mono text-[10px] uppercase text-emerald-600 dark:text-emerald-400"
                          >
                            READY
                          </Badge>
                        )}
                      </div>
                      {tool.note && (
                        <p className="mt-0.5 text-xs text-muted-foreground truncate">{tool.note}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!isCooldown && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            void setAiToolStatus(tool.id, tool.status === 'low' ? 'ready' : 'low')
                          }
                          className="h-7 px-2 font-mono text-[10px] text-muted-foreground hover:text-foreground"
                          title="Chuyển trạng thái Ready / Low"
                        >
                          {tool.status === 'low' ? (
                            <>
                              <CheckCircle2 className="size-3 text-emerald-500" />
                              Ready
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="size-3 text-amber-500" />
                              Low
                            </>
                          )}
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => void handleDelete(tool)}
                        className="size-7 text-muted-foreground hover:text-destructive"
                        aria-label={`Xóa ${tool.name}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Live Countdown Display when Cooldown */}
                  {isCooldown && tool.cooldownUntil && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-background/80 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <Clock className="size-3.5 text-amber-500" />
                        <span
                          data-testid="ai-cooldown-timer"
                          className="font-mono text-base font-semibold tracking-tight tabular-nums text-amber-600 dark:text-amber-300"
                        >
                          {formatCooldownCountdown(remainingMs)}
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          ({tool.cooldownLabel})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          Hồi lúc{' '}
                          {new Date(tool.cooldownUntil).toLocaleTimeString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void setAiToolStatus(tool.id, 'ready')}
                          className="h-6 gap-1 px-2 font-mono text-[10px]"
                        >
                          <RotateCcw className="size-3" />
                          Ready
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Quick Cooldown Trigger Row */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Bắt đầu hồi:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleStartCooldown(tool, '3h')}
                        className="h-7 px-2.5 font-mono text-[11px]"
                      >
                        3h
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleStartCooldown(tool, '5h')}
                        className="h-7 px-2.5 font-mono text-[11px]"
                      >
                        5h
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleStartCooldown(tool, 'midnight')}
                        className="h-7 px-2.5 font-mono text-[11px]"
                      >
                        Reset 00:00
                      </Button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
            Chưa có công cụ AI nào. Nhấn &ldquo;Thêm AI&rdquo; để theo dõi quota &amp; cooldown.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
