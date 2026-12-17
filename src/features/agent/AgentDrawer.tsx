import * as React from 'react'
import {
  AlertTriangle,
  AtSign,
  Bot,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  FileCode2,
  GraduationCap,
  KeyRound,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Timer,
  Trash2,
  X,
  XCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/features/auth/AuthContext'
import { useData } from '@/store/DataContext'
import { usePomodoro } from '@/features/pomodoro/PomodoroContext'
import {
  clearAgentMessages,
  confirmAgentAction,
  fetchAgentMessages,
  sendAgentMessage,
  type AgentClientAction,
  type AgentMessageRecord,
  type AgentToolAction,
} from '@/lib/agentApi'
import {
  AGENT_MENTIONS,
  detectActiveMentionQuery,
  filterAgentMentions,
  getStoredUserGeminiKey,
  insertMentionAtCursor,
  QUICK_AGENT_PROMPTS,
  tokenizeMentions,
  type AgentDomain,
} from './agentUtils'
import { cn } from '@/lib/utils'

interface AgentDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onOpenSettings: () => void
}

const DOMAIN_ICONS: Record<AgentDomain, React.ComponentType<{ className?: string }>> = {
  calendar: CalendarDays,
  todo: CheckSquare,
  pomodoro: Timer,
  study: GraduationCap,
  scratchpad: FileCode2,
}

const DOMAIN_TAG_COLORS: Record<AgentDomain, string> = {
  calendar: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
  todo: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
  pomodoro: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
  study: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30',
  scratchpad: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
}

function renderFormattedContent(text: string, highlightMentions = true): React.ReactNode {
  const lines = text.split('\n')
  return lines.map((line, lineIdx) => {
    const tokens = highlightMentions
      ? tokenizeMentions(line)
      : [{ type: 'text' as const, value: line }]

    return (
      <React.Fragment key={lineIdx}>
        {tokens.map((tok, tokIdx) => {
          if (tok.type === 'mention' && tok.domain) {
            return (
              <span
                key={tokIdx}
                className={cn(
                  'mx-0.5 inline-flex items-center rounded border px-1.5 py-0 font-mono text-[11px] font-semibold',
                  DOMAIN_TAG_COLORS[tok.domain],
                )}
              >
                {tok.value}
              </span>
            )
          }
          // Render inline **bold** and `code` segments safely without HTML injection
          const segments = tok.value.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
          return (
            <React.Fragment key={tokIdx}>
              {segments.map((seg, sIdx) => {
                if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
                  return (
                    <strong key={sIdx} className="font-semibold text-foreground">
                      {seg.slice(2, -2)}
                    </strong>
                  )
                }
                if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2) {
                  return (
                    <code
                      key={sIdx}
                      className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground"
                    >
                      {seg.slice(1, -1)}
                    </code>
                  )
                }
                return <React.Fragment key={sIdx}>{seg}</React.Fragment>
              })}
            </React.Fragment>
          )
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    )
  })
}

export function AgentDrawer({ open, onOpenChange, onOpenSettings }: AgentDrawerProps) {
  const { user } = useAuth()
  const { refreshData } = useData()
  const pomodoro = usePomodoro()
  const { toast } = useToast()

  const [messages, setMessages] = React.useState<AgentMessageRecord[]>([])
  const [loadingHistory, setLoadingHistory] = React.useState(false)
  const [sending, setSending] = React.useState(false)
  const [clearing, setClearing] = React.useState(false)
  const [confirmingId, setConfirmingId] = React.useState<string | null>(null)
  const [errorBanner, setErrorBanner] = React.useState<string | null>(null)

  const [input, setInput] = React.useState('')
  const [cursorPos, setCursorPos] = React.useState(0)
  const [mentionIdx, setMentionIdx] = React.useState(0)
  const [mentionDismissed, setMentionDismissed] = React.useState(false)
  const [hasPersonalKey, setHasPersonalKey] = React.useState(() =>
    Boolean(getStoredUserGeminiKey()),
  )

  const scrollEndRef = React.useRef<HTMLDivElement>(null)
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  const activeMention = React.useMemo(
    () => (mentionDismissed ? null : detectActiveMentionQuery(input, cursorPos)),
    [input, cursorPos, mentionDismissed],
  )
  const mentionMatches = React.useMemo(
    () => (activeMention ? filterAgentMentions(activeMention.query) : []),
    [activeMention],
  )
  const mentionMenuOpen = Boolean(activeMention && mentionMatches.length > 0)

  React.useEffect(() => {
    setMentionIdx(0)
  }, [activeMention?.query])

  // Load history + refresh personal key indicator whenever drawer opens
  React.useEffect(() => {
    if (!open) return
    setHasPersonalKey(Boolean(getStoredUserGeminiKey()))
    setErrorBanner(null)
    window.setTimeout(() => textareaRef.current?.focus(), 60)

    if (!user?.id) return
    let cancelled = false
    setLoadingHistory(true)
    void fetchAgentMessages(user.id)
      .then((rows) => {
        if (!cancelled) setMessages(rows)
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorBanner(err instanceof Error ? err.message : 'Không thể tải lịch sử trò chuyện.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, user?.id])

  // Auto-scroll to bottom when messages change
  React.useEffect(() => {
    if (!open) return
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending, open])

  // Esc closes mention popup first, then drawer
  React.useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mentionMenuOpen) {
          e.preventDefault()
          setMentionDismissed(true)
        } else {
          e.preventDefault()
          onOpenChange(false)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, mentionMenuOpen, onOpenChange])

  const executeClientActions = React.useCallback(
    async (actions: AgentClientAction[]) => {
      for (const act of actions) {
        if (act.type === 'start_pomodoro') {
          await pomodoro.startCustomFocus(act.minutes ?? 25, act.taskId ?? undefined)
        } else if (act.type === 'pause_pomodoro') {
          await pomodoro.pause()
          toast({
            title: 'Đã tạm dừng Pomodoro theo yêu cầu AI Agent',
          })
        }
      }
    },
    [pomodoro, toast],
  )

  const handleSelectMention = (tag: string) => {
    if (activeMention) {
      const { nextText, nextCursor } = insertMentionAtCursor(
        input,
        activeMention.startIndex,
        activeMention.endIndex,
        tag,
      )
      setInput(nextText)
      setCursorPos(nextCursor)
      setMentionDismissed(false)
      requestAnimationFrame(() => {
        textareaRef.current?.focus()
        textareaRef.current?.setSelectionRange(nextCursor, nextCursor)
      })
      return
    }

    // Clicked quick @ chip when no active @ query
    const spacer = input.length > 0 && !input.endsWith(' ') ? ' ' : ''
    const nextText = `${input}${spacer}${tag} `
    setInput(nextText)
    setCursorPos(nextText.length)
    setMentionDismissed(false)
    requestAnimationFrame(() => {
      textareaRef.current?.focus()
      textareaRef.current?.setSelectionRange(nextText.length, nextText.length)
    })
  }

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim()
    if (!text || sending) return

    setErrorBanner(null)
    setSending(true)
    if (!overrideText) {
      setInput('')
      setCursorPos(0)
    }

    const optimisticUser: AgentMessageRecord = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: text,
      toolActions: [],
      createdAt: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, optimisticUser])

    try {
      const res = await sendAgentMessage(text)
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        res.userMessage,
        res.assistantMessage,
      ])

      if (res.mutatedDomains.length > 0) {
        void refreshData(true)
      }
      if (res.clientActions.length > 0) {
        void executeClientActions(res.clientActions)
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id))
      if (!overrideText) {
        setInput(text)
      }
      setErrorBanner(err instanceof Error ? err.message : 'Không thể gọi Hub Agent.')
    } finally {
      setSending(false)
    }
  }

  const handleConfirmDecision = async (
    messageId: string,
    action: AgentToolAction,
    decision: 'confirm' | 'cancel',
  ) => {
    setConfirmingId(action.id)
    setErrorBanner(null)
    try {
      const res = await confirmAgentAction({
        messageId,
        actionId: action.id,
        decision,
      })
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                toolActions:
                  res.toolActions ??
                  m.toolActions.map((a) => (a.id === action.id ? res.action : a)),
              }
            : m,
        ),
      )
      if (decision === 'confirm' && res.mutatedDomains.length > 0) {
        void refreshData(true)
        toast({
          title: res.action.summary,
          variant: 'success',
        })
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Không thể thực thi xác nhận.')
    } finally {
      setConfirmingId(null)
    }
  }

  const handleClearConversation = async () => {
    if (!user?.id || clearing) return
    setClearing(true)
    try {
      await clearAgentMessages(user.id)
      setMessages([])
      setErrorBanner(null)
      toast({ title: 'Đã tạo hội thoại mới với Hub Agent' })
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Không thể xóa hội thoại.')
    } finally {
      setClearing(false)
    }
  }

  if (!open) return null

  return (
    <>
      {/* Subtle Backdrop */}
      <div
        aria-hidden="true"
        onClick={() => onOpenChange(false)}
        className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[1px] animate-overlay-in"
      />

      {/* Slide-over Right Agent Drawer */}
      <aside
        role="dialog"
        aria-label="Hub AI Agent"
        data-testid="agent-drawer"
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-border bg-card/96 text-card-foreground shadow-2xl backdrop-blur-md"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border/80 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/14 text-primary">
              <Sparkles className="size-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-heading truncate text-sm font-semibold tracking-tight">
                  Hub Agent
                </h2>
                <Badge variant="secondary" className="font-mono text-[9px] px-1.5 py-0">
                  2.5-flash
                </Badge>
              </div>
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false)
                  onOpenSettings()
                }}
                className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                title="Bấm để cấu hình Gemini API Key cá nhân trong Cài đặt"
              >
                <KeyRound className="size-2.5" />
                <span>{hasPersonalKey ? 'Key cá nhân (local)' : 'Key mặc định'}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={clearing || messages.length === 0}
              onClick={() => void handleClearConversation()}
              data-testid="agent-new-chat-btn"
              title="Xóa lịch sử & bắt đầu hội thoại mới"
              className="h-7.5 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              {clearing ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <RotateCcw className="size-3.5" />
              )}
              <span className="hidden sm:inline">Mới</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onOpenChange(false)}
              aria-label="Đóng Hub Agent"
              data-testid="agent-close-btn"
              className="size-7.5 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {loadingHistory ? (
            <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
              <Loader2 className="size-5 animate-spin text-primary" />
              <span>Đang tải hội thoại...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="space-y-4 py-4">
              <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Bot className="size-4 text-primary" />
                  <span>Trợ lý điều khiển trực tiếp Personal Hub</span>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Gõ <kbd className="rounded border border-border bg-background px-1 font-mono text-[10px]">@</kbd>{' '}
                  để gắn thẻ công cụ (<span className="font-mono text-foreground">@calendar</span>,{' '}
                  <span className="font-mono text-foreground">@todo</span>,{' '}
                  <span className="font-mono text-foreground">@pomodoro</span>,{' '}
                  <span className="font-mono text-foreground">@study</span>,{' '}
                  <span className="font-mono text-foreground">@scratchpad</span>). Mọi lệnh xóa đều
                  hỏi xác nhận an toàn trước khi thực thi.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {AGENT_MENTIONS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectMention(m.tag)}
                      className={cn(
                        'rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium transition-transform active:scale-95 cursor-pointer',
                        DOMAIN_TAG_COLORS[m.id],
                      )}
                    >
                      {m.tag}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  Gợi ý nhanh
                </p>
                <div className="space-y-1.5">
                  {QUICK_AGENT_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void handleSend(item.prompt)}
                      className="flex w-full flex-col gap-0.5 rounded-lg border border-border/80 bg-background/60 px-3 py-2 text-left transition-colors hover:border-primary/40 hover:bg-accent/50 cursor-pointer"
                    >
                      <span className="text-xs font-medium text-foreground">{item.label}</span>
                      <span className="line-clamp-1 text-[11px] text-muted-foreground">
                        {item.prompt}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user'
              return (
                <div
                  key={msg.id}
                  className={cn('flex flex-col gap-1.5', isUser ? 'items-end' : 'items-start')}
                >
                  <div
                    className={cn(
                      'max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed',
                      isUser
                        ? 'bg-primary/14 border border-primary/25 text-foreground'
                        : 'bg-muted/50 border border-border/80 text-foreground',
                    )}
                  >
                    {renderFormattedContent(msg.content, true)}
                  </div>

                  {/* Tool Action Cards inside Assistant Reply */}
                  {!isUser && msg.toolActions.length > 0 && (
                    <div className="w-full max-w-[95%] space-y-1.5">
                      {msg.toolActions.map((act) => {
                        const Icon = DOMAIN_ICONS[act.domain] ?? Sparkles

                        if (act.status === 'pending_confirmation') {
                          const isBusy = confirmingId === act.id
                          return (
                            <div
                              key={act.id}
                              data-testid="agent-confirm-card"
                              className="rounded-xl border border-amber-500/45 bg-amber-500/[0.08] p-3 text-xs space-y-2"
                            >
                              <div className="flex items-start gap-2">
                                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
                                <div className="min-w-0 flex-1">
                                  <p className="font-semibold text-foreground">{act.summary}</p>
                                  {act.detail && (
                                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                                      {act.detail}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center justify-end gap-2 pt-0.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleConfirmDecision(msg.id, act, 'cancel')
                                  }
                                  className="h-7 px-2.5 text-[11px]"
                                >
                                  Hủy
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleConfirmDecision(msg.id, act, 'confirm')
                                  }
                                  className="h-7 gap-1 px-2.5 text-[11px]"
                                >
                                  {isBusy ? (
                                    <Loader2 className="size-3 animate-spin" />
                                  ) : (
                                    <Trash2 className="size-3" />
                                  )}
                                  Xác nhận xóa
                                </Button>
                              </div>
                            </div>
                          )
                        }

                        if (act.kind === 'read' && act.status === 'executed') {
                          return (
                            <div
                              key={act.id}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-background/60 px-2.5 py-1 text-[11px] text-muted-foreground mr-1.5"
                            >
                              <Icon className="size-3 shrink-0 text-primary" />
                              <span>{act.summary}</span>
                              {act.detail && (
                                <span className="text-muted-foreground/75">• {act.detail}</span>
                              )}
                            </div>
                          )
                        }

                        const isError = act.status === 'error'
                        const isCancelled = act.status === 'cancelled'
                        return (
                          <div
                            key={act.id}
                            data-testid="agent-action-card"
                            className={cn(
                              'flex items-start gap-2 rounded-xl border px-3 py-2 text-xs',
                              isError
                                ? 'border-destructive/35 bg-destructive/10 text-destructive'
                                : isCancelled
                                  ? 'border-border/70 bg-muted/40 text-muted-foreground'
                                  : 'border-emerald-500/30 bg-emerald-500/[0.08] text-foreground',
                            )}
                          >
                            {isError || isCancelled ? (
                              <XCircle className="mt-0.5 size-3.5 shrink-0" />
                            ) : (
                              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-500" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <Icon className="size-3 shrink-0 opacity-75" />
                                <span className="font-medium leading-snug">{act.summary}</span>
                              </div>
                              {act.detail && (
                                <p className="mt-0.5 text-[11px] text-muted-foreground">
                                  {act.detail}
                                </p>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })
          )}

          {sending && (
            <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin text-primary shrink-0" />
              <span>Hub Agent đang phân tích và thực thi công cụ...</span>
            </div>
          )}

          {errorBanner && (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive space-y-1.5">
              <p className="leading-relaxed">{errorBanner}</p>
              {errorBanner.toLowerCase().includes('api key') && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onOpenChange(false)
                    onOpenSettings()
                  }}
                  className="h-7 gap-1.5 text-[11px]"
                >
                  <KeyRound className="size-3" />
                  Mở Cài đặt nhập Gemini API Key
                </Button>
              )}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Composer + Smart @mention Popup */}
        <div className="relative border-t border-border/80 bg-background/70 p-3">
          {mentionMenuOpen && (
            <div
              role="listbox"
              aria-label="Chọn công cụ @mention"
              data-testid="agent-mention-popup"
              className="absolute bottom-full left-3 right-3 mb-2 overflow-hidden rounded-xl border border-border bg-popover p-1.5 shadow-xl animate-popover-in"
            >
              <div className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Công cụ tích hợp (↑↓ • Enter)
              </div>
              {mentionMatches.map((item, idx) => {
                const Icon = DOMAIN_ICONS[item.id]
                const active = idx === mentionIdx
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      handleSelectMention(item.tag)
                    }}
                    onMouseEnter={() => setMentionIdx(idx)}
                    className={cn(
                      'flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer',
                      active ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50',
                    )}
                  >
                    <Icon className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'rounded border px-1.5 py-0 font-mono text-[11px] font-semibold',
                            DOMAIN_TAG_COLORS[item.id],
                          )}
                        >
                          {item.tag}
                        </span>
                        <span className="text-xs font-medium text-foreground">{item.label}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          <div className="flex items-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                const spacer = input.length > 0 && !input.endsWith(' ') ? ' ' : ''
                const next = `${input}${spacer}@`
                setInput(next)
                setCursorPos(next.length)
                setMentionDismissed(false)
                requestAnimationFrame(() => {
                  textareaRef.current?.focus()
                  textareaRef.current?.setSelectionRange(next.length, next.length)
                })
              }}
              aria-label="Chèn @mention công cụ"
              title="Gắn thẻ @calendar, @todo, @pomodoro..."
              className="size-8 shrink-0 text-muted-foreground hover:text-primary"
            >
              <AtSign className="size-4" />
            </Button>

            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                setCursorPos(e.target.selectionStart ?? e.target.value.length)
                setMentionDismissed(false)
              }}
              onSelect={(e) => {
                const el = e.currentTarget
                setCursorPos(el.selectionStart ?? el.value.length)
              }}
              onKeyDown={(e) => {
                if (mentionMenuOpen) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setMentionIdx((prev) => (prev + 1) % mentionMatches.length)
                    return
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setMentionIdx((prev) => (prev - 1 + mentionMatches.length) % mentionMatches.length)
                    return
                  }
                  if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault()
                    const chosen = mentionMatches[mentionIdx] ?? mentionMatches[0]
                    if (chosen) handleSelectMention(chosen.tag)
                    return
                  }
                }

                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void handleSend()
                }
              }}
              placeholder="Hỏi Agent hoặc gõ @ để chọn công cụ..."
              disabled={sending}
              data-testid="agent-input"
              className="max-h-32 min-h-[42px] flex-1 resize-none rounded-lg border border-input bg-card px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />

            <Button
              type="button"
              size="icon"
              disabled={sending || !input.trim()}
              onClick={() => void handleSend()}
              aria-label="Gửi tin nhắn cho AI Agent"
              data-testid="agent-send-btn"
              className="size-9 shrink-0"
            >
              {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </Button>
          </div>

          <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
            <span>Enter gửi • Shift+Enter xuống dòng • Gõ @ chọn công cụ</span>
            <kbd className="rounded border border-border bg-muted/60 px-1 py-0.2 font-mono">
              Alt+A
            </kbd>
          </div>
        </div>
      </aside>
    </>
  )
}
