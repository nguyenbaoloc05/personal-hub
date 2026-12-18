import * as React from 'react'
import {
  AlertTriangle,
  AtSign,
  Bot,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Globe,
  GraduationCap,
  KeyRound,
  Loader2,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Timer,
  Trash2,
  X,
  XCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/features/auth/AuthContext'
import { useData } from '@/store/DataContext'
import { usePomodoro } from '@/features/pomodoro/PomodoroContext'
import {
  AgentApiError,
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
  DEFAULT_GEMINI_MODEL,
  detectActiveMentionQuery,
  filterAgentMentions,
  formatFriendlyAgentError,
  formatModelBadgeLabel,
  GEMINI_API_KEY_URL,
  getStoredUserGeminiKey,
  getStoredUserGeminiModel,
  insertMentionAtCursor,
  maskApiKeyPreview,
  QUICK_AGENT_PROMPTS,
  RECOMMENDED_GEMINI_MODELS,
  setStoredUserGeminiKey,
  setStoredUserGeminiModel,
  tokenizeMentions,
  validateGeminiApiKeyInput,
  type AgentDomain,
} from './agentUtils'
import { AgentMarkdown } from './AgentMarkdown'
import { emitDynamicIslandAlert } from '@/lib/dynamicIslandBridge'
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
  web: Globe,
}

const DOMAIN_TAG_COLORS: Record<AgentDomain, string> = {
  calendar: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
  todo: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
  pomodoro: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
  study: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30',
  scratchpad: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  web: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
}

function renderUserText(text: string): React.ReactNode {
  const lines = text.split('\n')
  return lines.map((line, lineIdx) => {
    const tokens = tokenizeMentions(line)
    return (
      <React.Fragment key={lineIdx}>
        {tokens.map((tok, tokIdx) =>
          tok.type === 'mention' && tok.domain ? (
            <span
              key={tokIdx}
              className={cn(
                'mx-0.5 inline-flex items-center rounded border px-1.5 py-0 font-mono text-[11px] font-semibold',
                DOMAIN_TAG_COLORS[tok.domain],
              )}
            >
              {tok.value}
            </span>
          ) : (
            <React.Fragment key={tokIdx}>{tok.value}</React.Fragment>
          ),
        )}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    )
  })
}

export function AgentDrawer({ open, onOpenChange }: AgentDrawerProps) {
  const { user, displayHubName } = useAuth()
  const { refreshData } = useData()
  const pomodoro = usePomodoro()
  const { toast } = useToast()

  const workspaceTitle = displayHubName?.trim() || 'Orbit'

  const [messages, setMessages] = React.useState<AgentMessageRecord[]>([])
  const [loadingHistory, setLoadingHistory] = React.useState(false)
  const [sending, setSending] = React.useState(false)
  const [clearing, setClearing] = React.useState(false)
  const [confirmingId, setConfirmingId] = React.useState<string | null>(null)
  const [errorBanner, setErrorBanner] = React.useState<string | null>(null)
  const [errorCode, setErrorCode] = React.useState<string | undefined>(undefined)

  // BYOK personal Gemini API Key & Model state (localStorage only)
  const [personalKey, setPersonalKey] = React.useState(() => getStoredUserGeminiKey())
  const [personalModel, setPersonalModel] = React.useState(() => getStoredUserGeminiModel())
  const [keyPanelOpen, setKeyPanelOpen] = React.useState(false)
  const [keyDraft, setKeyDraft] = React.useState('')
  const [modelDraft, setModelDraft] = React.useState(() => getStoredUserGeminiModel())
  const [showKeyDraft, setShowKeyDraft] = React.useState(false)
  const [keyFormError, setKeyFormError] = React.useState<string | null>(null)

  // Chat composer & Google Search grounding toggle
  const [webSearchEnabled, setWebSearchEnabled] = React.useState(false)
  const [input, setInput] = React.useState('')
  const [cursorPos, setCursorPos] = React.useState(0)
  const [mentionIdx, setMentionIdx] = React.useState(0)
  const [mentionDismissed, setMentionDismissed] = React.useState(false)

  const scrollEndRef = React.useRef<HTMLDivElement>(null)
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  const hasPersonalKey = Boolean(personalKey)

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

  // Sync key & model from localStorage & load chat history whenever drawer opens
  React.useEffect(() => {
    if (!open) return
    const latestKey = getStoredUserGeminiKey()
    const latestModel = getStoredUserGeminiModel()
    setPersonalKey(latestKey)
    setKeyDraft(latestKey)
    setPersonalModel(latestModel)
    setModelDraft(latestModel)
    setKeyFormError(null)
    setErrorBanner(null)
    setErrorCode(undefined)
    if (latestKey) {
      setKeyPanelOpen(false)
      window.setTimeout(() => textareaRef.current?.focus(), 60)
    }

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
    if (!open || !hasPersonalKey || keyPanelOpen) return
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending, open, hasPersonalKey, keyPanelOpen])

  // Esc closes mention popup -> key panel -> drawer
  React.useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mentionMenuOpen) {
          e.preventDefault()
          setMentionDismissed(true)
        } else if (keyPanelOpen && hasPersonalKey) {
          e.preventDefault()
          setKeyPanelOpen(false)
        } else {
          e.preventDefault()
          onOpenChange(false)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, mentionMenuOpen, keyPanelOpen, hasPersonalKey, onOpenChange])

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

  const handleSaveApiKey = (e: React.FormEvent) => {
    e.preventDefault()
    setKeyFormError(null)
    const err = validateGeminiApiKeyInput(keyDraft)
    if (err) {
      setKeyFormError(err)
      return
    }
    const saved = setStoredUserGeminiKey(keyDraft)
    const savedModel = setStoredUserGeminiModel(modelDraft || DEFAULT_GEMINI_MODEL)
    setPersonalKey(saved)
    setKeyDraft(saved)
    setPersonalModel(savedModel)
    setModelDraft(savedModel)
    setKeyPanelOpen(false)
    setErrorBanner(null)
    setErrorCode(undefined)
    toast({
      title: `Đã lưu cấu hình Hub Agent (${formatModelBadgeLabel(savedModel)})`,
      description: 'Key và model chỉ lưu trên trình duyệt máy bạn.',
      variant: 'success',
    })
    window.setTimeout(() => textareaRef.current?.focus(), 60)
  }

  const handleRemoveApiKey = () => {
    setStoredUserGeminiKey('')
    setPersonalKey('')
    setKeyDraft('')
    setKeyFormError(null)
    setKeyPanelOpen(false)
    setErrorBanner(null)
    setErrorCode(undefined)
    toast({
      title: 'Đã xóa Gemini API Key khỏi trình duyệt',
      description: 'Bạn có thể dán key mới bất cứ lúc nào.',
    })
  }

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

    const latestKey = getStoredUserGeminiKey()
    if (!latestKey) {
      setPersonalKey('')
      return
    }

    setErrorBanner(null)
    setErrorCode(undefined)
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
      const res = await sendAgentMessage(text, {
        webSearch: webSearchEnabled,
        model: personalModel,
      })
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

      const executedActions = res.assistantMessage.toolActions.filter(
        (a) => a.status === 'executed',
      )
      if (executedActions.length > 0 || res.clientActions.length > 0) {
        const primarySummary =
          executedActions[0]?.summary ??
          (res.clientActions[0]?.type === 'start_pomodoro'
            ? `Đã bắt đầu Pomodoro ${res.clientActions[0].minutes ?? 25} phút`
            : 'Đã cập nhật không gian làm việc')
        emitDynamicIslandAlert({
          kind: 'agent',
          title:
            executedActions.length > 1
              ? `AI Agent hoàn tất ${executedActions.length} tác vụ`
              : 'AI Agent đã thực thi',
          subtitle: primarySummary,
        })
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id))
      if (!overrideText) {
        setInput(text)
      }
      if (err instanceof AgentApiError) {
        setErrorCode(err.code)
        if (err.code === 'MISSING_USER_API_KEY') {
          setPersonalKey('')
          return
        }
        setErrorBanner(formatFriendlyAgentError(err.message))
      } else {
        setErrorBanner(
          formatFriendlyAgentError(
            err instanceof Error ? err.message : 'Không thể gọi Hub Agent.',
          ),
        )
      }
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
        emitDynamicIslandAlert({
          kind: 'agent',
          title: 'AI Agent đã thực thi',
          subtitle: res.action.summary,
        })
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
      {/* Subtle Backdrop (Desktop only — Mobile opens fullscreen above Bottom Nav) */}
      <div
        aria-hidden="true"
        onClick={() => onOpenChange(false)}
        className="hidden md:block fixed inset-0 z-40 bg-black/25 backdrop-blur-[1px] animate-overlay-in"
      />

      {/* Fullscreen on Mobile (z-[60], 100dvh above Bottom Nav) / Slide-over Right Drawer on Desktop */}
      <aside
        role="dialog"
        aria-label="Hub AI Agent"
        data-testid="agent-drawer"
        className="fixed inset-0 z-[60] flex h-[100dvh] w-full flex-col overflow-hidden bg-card text-card-foreground md:inset-y-0 md:left-auto md:right-0 md:z-50 md:h-auto md:max-w-[460px] md:border-l md:border-border md:bg-card/96 md:shadow-2xl md:backdrop-blur-md"
      >
        {/* Header with iOS/Android safe-area-inset-top */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/80 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] md:py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex size-9 md:size-8 shrink-0 items-center justify-center rounded-lg bg-primary/14 text-primary">
              <Sparkles className="size-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-heading truncate text-sm font-semibold tracking-tight">
                  Hub Agent
                </h2>
                <Badge
                  variant="secondary"
                  data-testid="agent-model-badge"
                  title={`Model đang dùng: ${personalModel}`}
                  className="max-w-[130px] truncate font-mono text-[9.5px] px-1.5 py-0"
                >
                  {formatModelBadgeLabel(personalModel)}
                </Badge>
              </div>
              <p className="truncate font-mono text-[10px] text-muted-foreground">
                {hasPersonalKey
                  ? `BYOK • ${maskApiKeyPreview(personalKey)}`
                  : 'Cần Gemini API Key cá nhân'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {hasPersonalKey && (
              <>
                <Button
                  type="button"
                  variant={keyPanelOpen ? 'secondary' : 'ghost'}
                  size="icon-sm"
                  onClick={() => {
                    setKeyDraft(personalKey)
                    setModelDraft(personalModel)
                    setKeyFormError(null)
                    setKeyPanelOpen((prev) => !prev)
                  }}
                  data-testid="agent-manage-key-btn"
                  aria-label="Đổi API Key hoặc Model Gemini"
                  title="Đổi API Key & Model Gemini"
                  className={cn(
                    'size-10 md:size-8',
                    keyPanelOpen ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <KeyRound className="size-4 md:size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={clearing || messages.length === 0}
                  onClick={() => void handleClearConversation()}
                  data-testid="agent-new-chat-btn"
                  title="Xóa lịch sử & bắt đầu hội thoại mới"
                  className="h-10 min-w-[40px] md:h-8 md:min-w-0 gap-1 px-2.5 md:px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  {clearing ? (
                    <Loader2 className="size-4 md:size-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="size-4 md:size-3.5" />
                  )}
                  <span className="hidden sm:inline">Mới</span>
                </Button>
              </>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => onOpenChange(false)}
              aria-label="Đóng Hub Agent"
              data-testid="agent-close-btn"
              className="size-10 md:size-8 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4.5 md:size-4" />
            </Button>
          </div>
        </div>

        {/* Inline Key & Model Management Panel */}
        {hasPersonalKey && keyPanelOpen && (
          <div
            data-testid="agent-key-manager"
            className="shrink-0 max-h-[60dvh] overflow-y-auto border-b border-border/80 bg-muted/35 px-4 py-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <KeyRound className="size-3.5 text-primary" />
                <span>Cài đặt API Key &amp; Model Gemini</span>
              </div>
              <a
                href={GEMINI_API_KEY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                <span>Google AI Studio</span>
                <ExternalLink className="size-3" />
              </a>
            </div>
            <form onSubmit={handleSaveApiKey} className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="agent-key-edit"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Gemini API Key cá nhân
                </label>
                <div className="relative">
                  <Input
                    id="agent-key-edit"
                    type={showKeyDraft ? 'text' : 'password'}
                    value={keyDraft}
                    onChange={(e) => {
                      setKeyDraft(e.target.value)
                      setKeyFormError(null)
                    }}
                    placeholder="AIzaSy..."
                    autoComplete="off"
                    data-testid="agent-key-edit-input"
                    className="h-10 md:h-8.5 pr-10 font-mono text-base md:text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKeyDraft((prev) => !prev)}
                    aria-label={showKeyDraft ? 'Ẩn API Key' : 'Hiện API Key'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex size-8 items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {showKeyDraft ? <EyeOff className="size-4 md:size-3.5" /> : <Eye className="size-4 md:size-3.5" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="agent-model-edit"
                    className="text-[11px] font-medium text-muted-foreground"
                  >
                    Model Gemini (tự nhập được model mới)
                  </label>
                  {modelDraft.trim() !== DEFAULT_GEMINI_MODEL && (
                    <button
                      type="button"
                      onClick={() => setModelDraft(DEFAULT_GEMINI_MODEL)}
                      className="text-[10px] font-medium text-primary hover:underline cursor-pointer"
                    >
                      Về mặc định
                    </button>
                  )}
                </div>
                <Input
                  id="agent-model-edit"
                  type="text"
                  value={modelDraft}
                  onChange={(e) => setModelDraft(e.target.value)}
                  placeholder={DEFAULT_GEMINI_MODEL}
                  autoComplete="off"
                  data-testid="agent-model-input"
                  className="h-10 md:h-8.5 font-mono text-base md:text-xs"
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {RECOMMENDED_GEMINI_MODELS.map((m) => {
                    const selected = modelDraft.trim() === m.id
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setModelDraft(m.id)}
                        className={cn(
                          'rounded-md border px-2 py-1 font-mono text-[10px] transition-colors cursor-pointer',
                          selected
                            ? 'border-primary bg-primary/14 font-semibold text-primary'
                            : 'border-border/80 bg-background/70 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {m.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {keyFormError && (
                <p className="text-[11px] text-destructive break-words">{keyFormError}</p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleRemoveApiKey}
                  data-testid="agent-key-delete-btn"
                  className="h-10 md:h-8 gap-1 text-xs text-destructive hover:text-destructive"
                >
                  <Trash2 className="size-3.5 md:size-3" />
                  Xóa Key
                </Button>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setKeyPanelOpen(false)}
                    className="h-10 md:h-8 text-xs"
                  >
                    Đóng
                  </Button>
                  <Button type="submit" size="sm" className="h-10 md:h-8 text-xs">
                    Lưu cấu hình
                  </Button>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* VIEW A: First-Time 3-Step BYOK Onboarding (when user hasn't saved a personal Gemini key) */}
        {!hasPersonalKey ? (
          <div
            data-testid="agent-byok-onboarding"
            className="flex-1 overflow-y-auto px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4"
          >
            <div className="rounded-2xl border border-primary/25 bg-primary/[0.05] p-4 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
                  <KeyRound className="size-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-heading text-sm font-semibold text-foreground">
                    Kích hoạt AI Agent bằng API Key riêng của bạn
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">
                    Chỉ mất ~30 giây thiết lập 1 lần duy nhất để dùng trợ lý Gemini điều khiển
                    Lịch, Nhiệm vụ, Pomodoro và Tìm kiếm web trên {workspaceTitle}.
                  </p>
                </div>
              </div>

              {/* 3 Crystal-Clear Steps */}
              <ol className="space-y-3 text-xs">
                <li className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-card/90 p-3">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-[11px] font-bold text-primary">
                    1
                  </span>
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="leading-relaxed text-foreground">
                      Bấm nút bên dưới để mở <strong>Google AI Studio</strong> và đăng nhập bằng
                      Gmail cá nhân của bạn.
                    </p>
                    <a
                      href={GEMINI_API_KEY_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="agent-get-free-key-link"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground shadow-xs transition-opacity hover:opacity-90"
                    >
                      <Sparkles className="size-3.5" />
                      <span>Lấy API Key miễn phí</span>
                      <ExternalLink className="size-3" />
                    </a>
                  </div>
                </li>

                <li className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-card/90 p-3">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-[11px] font-bold text-primary">
                    2
                  </span>
                  <p className="leading-relaxed text-foreground">
                    Bấm <strong>&ldquo;Create API key&rdquo;</strong> rồi copy đoạn mã vừa tạo (bắt
                    đầu bằng <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">AIza...</code>).
                  </p>
                </li>

                <li className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-card/90 p-3">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-[11px] font-bold text-primary">
                    3
                  </span>
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <p className="leading-relaxed text-foreground">
                      Dán mã vào ô bên dưới và bấm <strong>&ldquo;Lưu &amp; Kích hoạt Agent&rdquo;</strong>:
                    </p>
                    <form onSubmit={handleSaveApiKey} className="space-y-2">
                      <div className="relative">
                        <Input
                          type={showKeyDraft ? 'text' : 'password'}
                          value={keyDraft}
                          onChange={(e) => {
                            setKeyDraft(e.target.value)
                            setKeyFormError(null)
                          }}
                          placeholder="Dán mã AIza... vào đây"
                          autoComplete="off"
                          data-testid="agent-onboarding-key-input"
                          className="h-10 md:h-9 pr-10 font-mono text-base md:text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setShowKeyDraft((prev) => !prev)}
                          aria-label={showKeyDraft ? 'Ẩn API Key' : 'Hiện API Key'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 flex size-8 items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          {showKeyDraft ? (
                            <EyeOff className="size-4 md:size-3.5" />
                          ) : (
                            <Eye className="size-4 md:size-3.5" />
                          )}
                        </button>
                      </div>
                      {keyFormError && (
                        <p className="text-[11px] text-destructive break-words">{keyFormError}</p>
                      )}
                      <Button
                        type="submit"
                        data-testid="agent-activate-btn"
                        className="w-full h-10 md:h-9 gap-1.5 text-xs font-medium"
                      >
                        <CheckCircle2 className="size-3.5" />
                        Lưu &amp; Kích hoạt Agent
                      </Button>
                    </form>
                  </div>
                </li>
              </ol>

              {/* Privacy & Free-tier Reassurance Note */}
              <div className="flex items-start gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                <p>
                  Miễn phí 100%, không cần thẻ ngân hàng. Key chỉ lưu trên trình duyệt của bạn và
                  dùng hạn mức riêng của tài khoản Google bạn.
                </p>
              </div>
            </div>
          </div>
        ) : (
          /* VIEW B: Active AI Agent Chat Workspace */
          <>
            <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 md:py-4 space-y-4">
              {loadingHistory ? (
                <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
                  <Loader2 className="size-5 animate-spin text-primary" />
                  <span>Đang tải hội thoại...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="space-y-3.5 md:space-y-4 py-1 md:py-3">
                  <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                      <Bot className="size-4 text-primary shrink-0" />
                      <span className="truncate">Trợ lý điều khiển trực tiếp {workspaceTitle}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Chạm công cụ <span className="font-mono font-semibold text-foreground">@</span>{' '}
                      để thao tác trong {workspaceTitle} hoặc bật <strong>Tìm kiếm web</strong> để
                      tra cứu thông tin mới nhất. Mọi lệnh xóa đều hỏi xác nhận trước.
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {AGENT_MENTIONS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleSelectMention(m.tag)}
                          className={cn(
                            'min-h-[32px] md:min-h-0 rounded-md border px-2.5 md:px-2 py-1 md:py-0.5 font-mono text-[11px] md:text-[10px] font-medium transition-transform active:scale-95 cursor-pointer',
                            DOMAIN_TAG_COLORS[m.id],
                          )}
                        >
                          {m.tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick Prompts: Horizontal scrollable compact chip bar on Mobile, stacked cards on Desktop */}
                  <div className="space-y-2">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Gợi ý nhanh
                    </p>
                    <div
                      data-testid="agent-quick-prompts"
                      className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:mx-0 md:flex-col md:gap-1.5 md:overflow-visible md:px-0 md:pb-0"
                    >
                      {QUICK_AGENT_PROMPTS.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => void handleSend(item.prompt)}
                          className="flex shrink-0 items-center rounded-full border border-border/80 bg-background/70 px-3.5 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-accent/50 cursor-pointer md:w-full md:flex-col md:items-start md:gap-0.5 md:rounded-lg md:px-3 md:py-2"
                        >
                          <span className="whitespace-nowrap text-xs font-medium text-foreground md:whitespace-normal">
                            {item.label}
                          </span>
                          <span className="hidden md:block line-clamp-1 text-[11px] text-muted-foreground">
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
                          'rounded-xl px-3.5 py-2.5 text-xs leading-relaxed',
                          isUser
                            ? 'max-w-[88%] bg-primary/14 border border-primary/25 text-foreground'
                            : 'w-full max-w-[96%] bg-muted/45 border border-border/80 text-foreground',
                        )}
                      >
                        {isUser ? (
                          renderUserText(msg.content)
                        ) : (
                          <AgentMarkdown content={msg.content} />
                        )}
                      </div>

                      {/* Tool Action Cards inside Assistant Reply */}
                      {!isUser && msg.toolActions.length > 0 && (
                        <div className="w-full max-w-[96%] space-y-1.5">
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

                            // Google Search Grounding Sources Card
                            if (act.domain === 'web') {
                              return (
                                <div
                                  key={act.id}
                                  data-testid="agent-web-search-card"
                                  className="rounded-xl border border-cyan-500/30 bg-cyan-500/[0.07] px-3 py-2 text-xs space-y-1.5"
                                >
                                  <div className="flex items-center gap-1.5 font-medium text-foreground">
                                    <Globe className="size-3.5 shrink-0 text-cyan-500" />
                                    <span>{act.summary}</span>
                                  </div>
                                  {act.detail && (
                                    <p className="text-[11px] text-muted-foreground">{act.detail}</p>
                                  )}
                                  {act.sources && act.sources.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                      {act.sources.map((src, sIdx) => (
                                        <a
                                          key={sIdx}
                                          href={src.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex max-w-[200px] items-center gap-1 rounded-md border border-border/80 bg-background/80 px-2 py-0.5 text-[10px] font-medium text-foreground hover:border-primary/40 hover:text-primary transition-colors"
                                          title={src.url}
                                        >
                                          <span className="truncate">{src.title}</span>
                                          <ExternalLink className="size-2.5 shrink-0 opacity-70" />
                                        </a>
                                      ))}
                                    </div>
                                  )}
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
                  <span>
                    {webSearchEnabled
                      ? 'Hub Agent đang tra cứu Google Search và tổng hợp...'
                      : 'Hub Agent đang phân tích và thực thi công cụ...'}
                  </span>
                </div>
              )}

              {errorBanner && (
                <div
                  data-testid="agent-error-banner"
                  className="overflow-hidden rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive space-y-2"
                >
                  <p className="break-words whitespace-pre-wrap leading-relaxed">{errorBanner}</p>
                  {(errorCode === 'INVALID_USER_API_KEY' ||
                    errorCode === 'MODEL_NOT_FOUND' ||
                    errorCode === 'RATE_LIMITED' ||
                    errorBanner.toLowerCase().includes('api key') ||
                    errorBanner.toLowerCase().includes('model')) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setKeyDraft(personalKey)
                        setModelDraft(personalModel)
                        setKeyPanelOpen(true)
                      }}
                      className="h-9 md:h-7.5 gap-1.5 text-[11px]"
                    >
                      <KeyRound className="size-3" />
                      Đổi Model / API Key
                    </Button>
                  )}
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Composer + Web Search Toggle + Smart @mention Popup (safe-area bottom protected) */}
            <div className="relative shrink-0 border-t border-border/80 bg-background/85 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
              {mentionMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Chọn công cụ @mention"
                  data-testid="agent-mention-popup"
                  className="absolute bottom-full left-3 right-3 mb-2 max-h-60 overflow-y-auto rounded-xl border border-border bg-popover p-1.5 shadow-xl animate-popover-in"
                >
                  <div className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    Công cụ tích hợp <span className="hidden md:inline">(↑↓ • Enter)</span>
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
                          'flex w-full min-h-[44px] md:min-h-0 items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer',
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
                            <span className="text-xs font-medium text-foreground">
                              {item.label}
                            </span>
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

              {/* Mode Toolbar: Web Search Grounding Toggle + @mention trigger */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWebSearchEnabled((prev) => !prev)}
                    data-testid="agent-web-search-toggle"
                    aria-pressed={webSearchEnabled}
                    title="Bật Google Search Grounding để tra cứu thông tin mới nhất trên Internet"
                    className={cn(
                      'inline-flex h-9 md:h-7 items-center gap-1.5 rounded-full border px-3 md:px-2.5 text-xs md:text-[11px] font-medium transition-all cursor-pointer',
                      webSearchEnabled
                        ? 'border-cyan-500/45 bg-cyan-500/14 text-cyan-600 dark:text-cyan-300 shadow-2xs'
                        : 'border-border/80 bg-muted/45 text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Globe className="size-3.5 md:size-3" />
                    <span>Tìm kiếm web</span>
                    <span
                      className={cn(
                        'size-1.5 rounded-full',
                        webSearchEnabled ? 'bg-cyan-500 animate-pulse' : 'bg-muted-foreground/40',
                      )}
                    />
                  </button>

                  <button
                    type="button"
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
                    className="inline-flex h-9 md:h-7 items-center gap-1 rounded-full border border-border/80 bg-muted/45 px-3 md:px-2 text-xs md:text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    title="Gắn thẻ @calendar, @todo, @pomodoro..."
                  >
                    <AtSign className="size-3.5 md:size-3" />
                    <span>Công cụ</span>
                  </button>
                </div>

                <kbd className="hidden md:inline-flex rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground">
                  Alt+A
                </kbd>
              </div>

              <div className="flex items-end gap-2">
                <textarea
                  ref={textareaRef}
                  rows={1}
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
                        setMentionIdx(
                          (prev) => (prev - 1 + mentionMatches.length) % mentionMatches.length,
                        )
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
                  placeholder={
                    webSearchEnabled
                      ? 'Hỏi thông tin mới nhất trên web...'
                      : 'Hỏi Agent hoặc gõ @ để chọn công cụ...'
                  }
                  disabled={sending}
                  data-testid="agent-input"
                  className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-input bg-card px-3 py-2.5 text-base md:text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />

                <Button
                  type="button"
                  size="icon"
                  disabled={sending || !input.trim()}
                  onClick={() => void handleSend()}
                  aria-label="Gửi tin nhắn cho AI Agent"
                  data-testid="agent-send-btn"
                  className="size-11 md:size-10 shrink-0 rounded-xl"
                >
                  {sending ? (
                    <Loader2 className="size-4.5 md:size-4 animate-spin" />
                  ) : (
                    <Send className="size-4.5 md:size-4" />
                  )}
                </Button>
              </div>
            </div>
          </>
        )}
      </aside>
    </>
  )
}
