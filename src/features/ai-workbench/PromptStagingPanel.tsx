import * as React from 'react'
import { Check, Copy, Eraser, ExternalLink, Sparkles, Wand2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useData } from '@/store/DataContext'
import { buildCombinedPrompt, estimatePromptStats } from './tokenUtils'
import { useToast } from '@/components/ui/toast'

const PROMPT_TEMPLATES: Array<{
  id: string
  label: string
  context: string
  request: string
}> = [
  {
    id: 'debug',
    label: 'Debug lỗi',
    context: 'Ngôn ngữ / Stack:\nThông báo lỗi / Stack trace:\nĐoạn code liên quan:\n',
    request:
      '1. Giải thích ngắn gọn nguyên nhân gốc rễ (root cause).\n2. Đề xuất bản sửa lỗi tối giản, an toàn nhất kèm code cụ thể.\n3. Lưu ý các edge case cần kiểm tra sau khi sửa.',
  },
  {
    id: 'review',
    label: 'Review Code',
    context: 'Mục tiêu chức năng:\nĐoạn code cần review:\n',
    request:
      'Review đoạn code trên theo thứ tự ưu tiên: (1) Bug tiềm ẩn & bảo mật, (2) Hiệu năng, (3) Khả năng bảo trì. Chỉ nêu điểm thực sự đáng sửa kèm diff mẫu.',
  },
  {
    id: 'summarize',
    label: 'Tóm tắt tài liệu',
    context: 'Nội dung bài báo / tài liệu / slide:\n',
    request:
      'Tóm tắt tài liệu trên thành:\n- 5 ý chính cốt lõi (bullet ngắn gọn)\n- Công thức / thuật ngữ quan trọng cần nhớ\n- 3 câu hỏi tự kiểm tra hiểu bài.',
  },
  {
    id: 'plan',
    label: 'Lập kế hoạch',
    context: 'Mục tiêu & deadline:\nRàng buộc hiện có (thời gian, công cụ):\n',
    request:
      'Chia mục tiêu trên thành lộ trình từng mốc rõ ràng, ưu tiên P1 trước, mỗi bước kèm thời lượng ước tính và tiêu chí hoàn thành (Definition of Done).',
  },
  {
    id: 'report',
    label: 'Viết báo cáo',
    context: 'Chủ đề / Chương báo cáo:\nCác gạch đầu dòng ý chính & số liệu:\n',
    request:
      'Viết lại thành đoạn văn học thuật mạch lạc, súc tích, chuẩn văn phong báo cáo đồ án kỹ thuật, giữ nguyên chính xác mọi số liệu đã cung cấp.',
  },
]

const QUICK_AI_TARGETS = [
  { name: 'ChatGPT', url: 'https://chatgpt.com' },
  { name: 'Gemini', url: 'https://gemini.google.com' },
  { name: 'Claude', url: 'https://claude.ai' },
]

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
  const { aiPromptDraft, saveAiPromptDraft, flushAiPromptDraft } = useData()

  const [context, setContext] = React.useState(aiPromptDraft.context)
  const [request, setRequest] = React.useState(aiPromptDraft.request)
  const [copied, setCopied] = React.useState(false)
  const focusedRef = React.useRef(false)

  React.useEffect(() => {
    if (!focusedRef.current) {
      setContext(aiPromptDraft.context)
      setRequest(aiPromptDraft.request)
    }
  }, [aiPromptDraft.context, aiPromptDraft.request])

  const handleContextChange = (val: string) => {
    setContext(val)
    saveAiPromptDraft(val, request)
  }

  const handleRequestChange = (val: string) => {
    setRequest(val)
    saveAiPromptDraft(context, val)
  }

  const handleApplyTemplate = (tpl: (typeof PROMPT_TEMPLATES)[number]) => {
    const nextContext = context.trim() ? context : tpl.context
    const nextRequest = tpl.request
    setContext(nextContext)
    setRequest(nextRequest)
    saveAiPromptDraft(nextContext, nextRequest, true)
    toast({
      title: `Đã nạp mẫu "${tpl.label}"`,
      description: context.trim()
        ? 'Giữ nguyên Context của bạn và cập nhật phần Yêu cầu chính.'
        : 'Điền nhanh dữ liệu của bạn vào khung mẫu rồi bấm Copy.',
      variant: 'success',
    })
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

  const handleClear = () => {
    setContext('')
    setRequest('')
    saveAiPromptDraft('', '', true)
    toast({ title: 'Đã xóa trắng Prompt Staging' })
  }

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-3 flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" />
          <CardTitle className="text-sm">Prompt Staging &amp; Token Estimator</CardTitle>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {stats.modeLabel}
        </span>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Flat Telemetry Strip */}
        <div className="grid grid-cols-3 divide-x divide-border/70 border-y border-border/70 py-3">
          <div className="pr-3">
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

          <div className="px-3">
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

          <div className="pl-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-primary">
              Est. Tokens
            </div>
            <div
              data-testid="prompt-token-count"
              className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-primary"
            >
              ~{stats.estimatedTokens.toLocaleString('vi-VN')}
            </div>
          </div>
        </div>

        {/* 1-Click Engineer Prompt Templates */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <Wand2 className="size-3 text-[var(--accent-secondary)]" />
            <span>Mẫu Prompt nhanh</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PROMPT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleApplyTemplate(tpl)}
                className="rounded-lg border border-border bg-muted/35 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-foreground cursor-pointer"
              >
                {tpl.label}
              </button>
            ))}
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
              void flushAiPromptDraft()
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
              void flushAiPromptDraft()
            }}
            onChange={(e) => handleRequestChange(e.target.value)}
            rows={5}
            placeholder="Liệt kê toàn bộ câu hỏi, tiêu chí đầu ra để gửi gọn trong 1 turn duy nhất..."
            className="w-full rounded-lg border border-input bg-background/70 p-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/60"
          />
        </div>

        {/* Reference Breakdown & Actions */}
        <div className="space-y-3 border-t border-border/70 pt-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="font-mono text-[11px] text-muted-foreground tabular-nums">
              Tham chiếu: EN ~{stats.enEstimate} tok (4 ch/t) • VI ~{stats.viEstimate} tok (2.5 ch/t)
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!combinedPrompt}
                onClick={handleClear}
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

          {/* Quick Open AI Targets after Copy */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="font-mono text-[10px] uppercase tracking-wider">Mở nhanh AI để dán:</span>
            <div className="flex items-center gap-1.5">
              {QUICK_AI_TARGETS.map((ai) => (
                <a
                  key={ai.name}
                  href={ai.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/30 px-2 py-0.5 font-mono text-[10px] text-foreground/85 transition-colors hover:border-primary/40 hover:bg-accent"
                >
                  <span>{ai.name}</span>
                  <ExternalLink className="size-2.5 text-muted-foreground" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
