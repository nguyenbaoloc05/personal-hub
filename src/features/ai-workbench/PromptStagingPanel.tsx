import * as React from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy, Eraser, Sparkles } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { APP_STATE_KEYS, db } from '@/db/database'
import { DEFAULT_AI_PROMPT_DRAFT, type AiPromptDraft } from '@/db/types'
import { saveAiPromptDraft } from '@/db/mutations'
import { buildCombinedPrompt, estimatePromptStats } from './tokenUtils'
import { useToast } from '@/components/ui/toast'

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fallback
  }
  try {
    const el = document.createElement('textarea')
    el.value = text
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(el)
    return ok
  } catch {
    return false
  }
}

export function PromptStagingPanel() {
  const { toast } = useToast()
  const draftRow = useLiveQuery(() => db.appState.get(APP_STATE_KEYS.AI_PROMPT_DRAFT), [])

  const [context, setContext] = React.useState('')
  const [request, setRequest] = React.useState('')
  const [copied, setCopied] = React.useState(false)
  const hydratedRef = React.useRef(false)
  const focusedRef = React.useRef(false)

  React.useEffect(() => {
    if (draftRow === undefined) return
    const val: AiPromptDraft =
      draftRow && typeof draftRow.value === 'object' && draftRow.value !== null
        ? { ...DEFAULT_AI_PROMPT_DRAFT, ...(draftRow.value as Partial<AiPromptDraft>) }
        : DEFAULT_AI_PROMPT_DRAFT

    if (!hydratedRef.current || !focusedRef.current) {
      setContext(val.context)
      setRequest(val.request)
      hydratedRef.current = true
    }
  }, [draftRow])

  const handleContextChange = (val: string) => {
    setContext(val)
    void saveAiPromptDraft(val, request)
  }

  const handleRequestChange = (val: string) => {
    setRequest(val)
    void saveAiPromptDraft(context, val)
  }

  const combinedPrompt = React.useMemo(
    () => buildCombinedPrompt(context, request),
    [context, request],
  )
  const stats = React.useMemo(() => estimatePromptStats(combinedPrompt), [combinedPrompt])

  const handleCopyCombined = async () => {
    if (!combinedPrompt) return
    const ok = await copyText(combinedPrompt)
    if (ok) {
      setCopied(true)
      toast({
        title: 'Đã sao chép Combined Prompt',
        description: `${stats.chars} ký tự • ~${stats.estimatedTokens} tokens.`,
        variant: 'success',
      })
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  const handleClear = async () => {
    setContext('')
    setRequest('')
    await saveAiPromptDraft('', '')
    toast({ title: 'Đã xóa trắng Prompt Staging' })
  }

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3 flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-muted-foreground" />
          <CardTitle className="text-sm">Prompt Staging &amp; Token Estimator</CardTitle>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {stats.modeLabel}
        </span>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Live Telemetry Bar */}
        <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/30 p-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Ký tự
            </div>
            <div
              data-testid="prompt-char-count"
              className="mt-0.5 font-mono text-lg font-semibold tabular-nums"
            >
              {stats.chars.toLocaleString('vi-VN')}
            </div>
          </div>

          <div className="border-x border-border/70 px-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Số từ
            </div>
            <div
              data-testid="prompt-word-count"
              className="mt-0.5 font-mono text-lg font-semibold tabular-nums"
            >
              {stats.words.toLocaleString('vi-VN')}
            </div>
          </div>

          <div className="pl-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Est. Tokens
            </div>
            <div
              data-testid="prompt-token-count"
              className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400"
            >
              ~{stats.estimatedTokens.toLocaleString('vi-VN')}
            </div>
          </div>
        </div>

        {/* Section 1: Context */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="prompt-context" className="font-mono text-xs uppercase tracking-wider">
              1. Context (Code / Log / Tài liệu nền)
            </Label>
            <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
              {context.length} chars
            </span>
          </div>
          <textarea
            id="prompt-context"
            data-testid="prompt-context-input"
            value={context}
            onFocus={() => {
              focusedRef.current = true
            }}
            onBlur={() => {
              focusedRef.current = false
            }}
            onChange={(e) => handleContextChange(e.target.value)}
            rows={6}
            placeholder="Dán đoạn code, schema, stack trace hoặc ràng buộc hệ thống..."
            className="w-full rounded-lg border border-input bg-background/70 p-3 font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/60"
          />
        </div>

        {/* Section 2: Main Request */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="prompt-request" className="font-mono text-xs uppercase tracking-wider">
              2. Yêu cầu chính (Gom 1 lượt hỏi)
            </Label>
            <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
              {request.length} chars
            </span>
          </div>
          <textarea
            id="prompt-request"
            data-testid="prompt-request-input"
            value={request}
            onFocus={() => {
              focusedRef.current = true
            }}
            onBlur={() => {
              focusedRef.current = false
            }}
            onChange={(e) => handleRequestChange(e.target.value)}
            rows={5}
            placeholder="Liệt kê toàn bộ câu hỏi, tiêu chí đầu ra để gửi gọn trong 1 turn duy nhất..."
            className="w-full rounded-lg border border-input bg-background/70 p-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/60"
          />
        </div>

        {/* Reference Breakdown & Actions */}
        <div className="flex flex-col gap-3 border-t border-border/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="font-mono text-[11px] text-muted-foreground tabular-nums">
            Tham chiếu: EN ~{stats.enEstimate} tok (4 ch/t) • VI ~{stats.viEstimate} tok (2.5 ch/t)
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!combinedPrompt}
              onClick={() => void handleClear()}
              className="gap-1.5"
            >
              <Eraser className="size-3.5" />
              Clear
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!combinedPrompt}
              onClick={() => void handleCopyCombined()}
              className="gap-1.5"
              data-testid="copy-combined-prompt"
            >
              {copied ? (
                <>
                  <Check className="size-3.5" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="size-3.5" />
                  Copy Combined Prompt
                </>
              )}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
