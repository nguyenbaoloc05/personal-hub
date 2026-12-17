import * as React from 'react'
import {
  Check,
  CheckSquare,
  Copy,
  ExternalLink,
  FileCode2,
  Pin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import type { ScratchpadNote } from '@/db/types'
import { useData } from '@/store/DataContext'
import { getTodayKey } from '@/lib/date'
import { cn, createId } from '@/lib/utils'
import { useToast } from '@/components/ui/toast'

interface QuickScratchpadProps {
  notes: ScratchpadNote[]
}

const URL_REGEX = /https?:\/\/[^\s]+/i

function extractFirstUrl(text: string): string | null {
  const match = text.match(URL_REGEX)
  return match ? match[0] : null
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

interface ScratchpadNoteRowProps {
  note: ScratchpadNote
  onUpdate: (note: ScratchpadNote) => void
  onTogglePin: (id: string) => void
  onConvertToTask: (content: string) => void
  onFlush: (id: string) => void
  onDelete: (id: string) => void
}

function ScratchpadNoteRow({
  note,
  onUpdate,
  onTogglePin,
  onConvertToTask,
  onFlush,
  onDelete,
}: ScratchpadNoteRowProps) {
  const { toast } = useToast()
  const [content, setContent] = React.useState(note.content)
  const [copied, setCopied] = React.useState(false)
  const focusedRef = React.useRef(false)

  React.useEffect(() => {
    if (!focusedRef.current && note.content !== content) {
      setContent(note.content)
    }
  }, [note.content, content])

  const handleChange = (nextValue: string) => {
    setContent(nextValue)
    onUpdate({
      ...note,
      content: nextValue,
      updatedAt: Date.now(),
    })
  }

  const handleCopy = async () => {
    if (!content.trim()) return
    const ok = await copyToClipboard(content)
    if (ok) {
      setCopied(true)
      toast({ title: 'Đã sao chép vào clipboard', variant: 'success' })
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  const detectedUrl = extractFirstUrl(content)

  return (
    <div
      className={cn(
        'group py-3 transition-colors duration-150 first:pt-2.5 last:pb-0',
        note.pinned && 'bg-primary/[0.04] -mx-2 px-2 rounded-lg',
      )}
    >
      <textarea
        value={content}
        onFocus={() => {
          focusedRef.current = true
        }}
        onBlur={() => {
          focusedRef.current = false
          onFlush(note.id)
        }}
        onChange={(e) => handleChange(e.target.value)}
        rows={Math.min(6, Math.max(2, content.split('\n').length))}
        placeholder="Nhập ghi chú, link hoặc đoạn code..."
        className="w-full resize-none bg-transparent font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground/65 focus:outline-none"
      />

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground/75 tabular-nums">
          {note.pinned && (
            <span className="inline-flex items-center gap-0.5 font-semibold text-primary">
              <Pin className="size-2.5" />
              Ghim
            </span>
          )}
          <span>
            {new Date(note.updatedAt).toLocaleTimeString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </div>

        <div className="flex items-center gap-0.5 opacity-75 transition-opacity duration-150 group-hover:opacity-100">
          <button
            type="button"
            onClick={() => onTogglePin(note.id)}
            className={cn(
              'inline-flex size-6 items-center justify-center rounded-md transition-colors duration-150 hover:bg-accent cursor-pointer',
              note.pinned ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
            )}
            title={note.pinned ? 'Bỏ ghim ghi chú' : 'Ghim ghi chú lên đầu'}
            aria-label={note.pinned ? 'Bỏ ghim ghi chú' : 'Ghim ghi chú'}
          >
            <Pin className="size-3" />
          </button>

          {content.trim() && (
            <button
              type="button"
              onClick={() => onConvertToTask(content)}
              className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-primary cursor-pointer"
              title="Chuyển ghi chú này thành nhiệm vụ hôm nay"
              aria-label="Chuyển ghi chú thành Task"
            >
              <CheckSquare className="size-3" />
            </button>
          )}

          {detectedUrl && (
            <a
              href={detectedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground"
              title="Mở link"
              aria-label="Mở liên kết trong ghi chú"
            >
              <ExternalLink className="size-3" />
            </a>
          )}
          <button
            type="button"
            onClick={() => void handleCopy()}
            disabled={!content.trim()}
            className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 font-mono text-[10px] text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground disabled:opacity-40 cursor-pointer"
            aria-label="Copy ghi chú"
          >
            {copied ? (
              <>
                <Check className="size-3 text-primary" />
                <span className="text-primary">Đã chép</span>
              </>
            ) : (
              <>
                <Copy className="size-3" />
                <span>Copy</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => onDelete(note.id)}
            className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-destructive cursor-pointer"
            aria-label="Xóa ghi chú"
          >
            <Trash2 className="size-3" />
          </button>
        </div>
      </div>
    </div>
  )
}

export function QuickScratchpad({ notes }: QuickScratchpadProps) {
  const { toast } = useToast()
  const {
    createTask,
    upsertScratchpadNote,
    toggleScratchpadPinned,
    flushScratchpadNote,
    deleteScratchpadNote,
  } = useData()

  const [draftId, setDraftId] = React.useState<string>(() => createId())
  const [draftContent, setDraftContent] = React.useState('')
  const [draftCreatedAt, setDraftCreatedAt] = React.useState<number | null>(null)
  const [draftCopied, setDraftCopied] = React.useState(false)
  const [saveState, setSaveState] = React.useState<'idle' | 'saved'>('idle')
  const [searchQuery, setSearchQuery] = React.useState('')
  const draftInputRef = React.useRef<HTMLTextAreaElement>(null)

  const handleDraftChange = (val: string) => {
    setDraftContent(val)
    const now = Date.now()

    if (!val.trim()) {
      if (draftCreatedAt !== null) {
        void deleteScratchpadNote(draftId)
        setDraftCreatedAt(null)
        setSaveState('idle')
      }
      return
    }

    const createdAt = draftCreatedAt ?? now
    if (draftCreatedAt === null) {
      setDraftCreatedAt(createdAt)
    }

    upsertScratchpadNote({
      id: draftId,
      content: val,
      pinned: false,
      createdAt,
      updatedAt: now,
    })
    setSaveState('saved')
  }

  const handleStartNewNote = () => {
    if (draftContent.trim()) {
      void flushScratchpadNote(draftId)
      setDraftId(createId())
      setDraftContent('')
      setDraftCreatedAt(null)
      setSaveState('idle')
    }
    draftInputRef.current?.focus()
  }

  const handleDraftCopy = async () => {
    if (!draftContent.trim()) return
    const ok = await copyToClipboard(draftContent)
    if (ok) {
      setDraftCopied(true)
      toast({ title: 'Đã sao chép vào clipboard', variant: 'success' })
      window.setTimeout(() => setDraftCopied(false), 1800)
    }
  }

  const handleDeleteDraft = () => {
    if (draftCreatedAt !== null) {
      void deleteScratchpadNote(draftId)
    }
    setDraftId(createId())
    setDraftContent('')
    setDraftCreatedAt(null)
    setSaveState('idle')
  }

  const handleConvertToTask = async (rawContent: string) => {
    const lines = rawContent
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
    if (lines.length === 0) return
    const title = lines[0].slice(0, 140)
    const extraNotes = lines.slice(1).join('\n')
    await createTask({
      title,
      notes: extraNotes,
      category: 'Công việc',
      priority: 'P2',
      dueDate: getTodayKey(),
    })
    toast({
      title: 'Đã chuyển ghi chú thành nhiệm vụ hôm nay',
      description: title,
      variant: 'success',
    })
  }

  const allSavedNotes = React.useMemo(
    () =>
      notes
        .filter((n) => n.id !== draftId)
        .sort(
          (a, b) =>
            Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
            b.createdAt - a.createdAt,
        ),
    [notes, draftId],
  )

  const filteredSavedList = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return allSavedNotes
    return allSavedNotes.filter((n) => n.content.toLowerCase().includes(q))
  }, [allSavedNotes, searchQuery])

  return (
    <Card className="flex flex-col lg:sticky lg:top-20">
      <CardHeader className="pb-3 flex-row items-center justify-between gap-2 space-y-0 border-b border-slate-200/60 dark:border-white/[0.05]">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="size-4 text-primary shrink-0" />
          <CardTitle className="truncate">Ghi chú nhanh</CardTitle>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {saveState === 'saved' ? (
            <span className="font-mono text-[10px] text-primary">Đã lưu</span>
          ) : notes.length > 0 ? (
            <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
              {notes.length}
            </span>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleStartNewNote}
            className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            title="Tạo ghi chú mới (Ctrl+Enter)"
          >
            <Plus className="size-3.5" />
            Mới
          </Button>
        </div>
      </CardHeader>

      {/* Seamless unified writing surface — zero box-in-box nesting */}
      <CardContent className="pt-4 space-y-3">
        <div>
          <textarea
            ref={draftInputRef}
            data-testid="scratchpad-draft-input"
            value={draftContent}
            onChange={(e) => handleDraftChange(e.target.value)}
            onBlur={() => {
              if (draftCreatedAt !== null) void flushScratchpadNote(draftId)
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault()
                handleStartNewNote()
              }
            }}
            rows={allSavedNotes.length === 0 ? 7 : 4}
            placeholder="Dán nhanh liên kết, đoạn code hoặc ý tưởng tạm... Tự động lưu ngay khi bạn gõ."
            className="w-full resize-none bg-transparent font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
          />

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200/60 dark:border-white/[0.05] pt-2.5">
            <span className="text-[11px] text-muted-foreground/75">
              {draftContent.trim() ? 'Ctrl+Enter để tách thành ghi chú mới' : 'Tự động đồng bộ'}
            </span>
            {draftContent.trim() && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleConvertToTask(draftContent)}
                  className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-primary cursor-pointer"
                  title="Chuyển thành nhiệm vụ hôm nay"
                  aria-label="Chuyển ghi chú đang nhập thành Task"
                >
                  <CheckSquare className="size-3" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDraftCopy()}
                  className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 font-mono text-[10px] text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground cursor-pointer"
                  aria-label="Copy ghi chú đang nhập"
                >
                  {draftCopied ? (
                    <>
                      <Check className="size-3 text-primary" />
                      <span className="text-primary">Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDeleteDraft}
                  className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-destructive cursor-pointer"
                  aria-label="Xóa ghi chú đang nhập"
                >
                  <Trash2 className="size-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Inline Search Filter when >= 3 saved notes */}
        {allSavedNotes.length >= 3 && (
          <div className="relative pt-1">
            <Search className="pointer-events-none absolute left-2.5 top-[calc(50%+2px)] size-3 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Lọc ghi chú đã lưu..."
              className="h-7 w-full rounded-lg border border-slate-200/70 dark:border-white/[0.08] bg-background/50 pl-7 pr-2.5 text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-ring/40 transition-all duration-150"
            />
          </div>
        )}

        {/* Saved Notes List — only shown when saved notes exist (clean empty placeholder above) */}
        {filteredSavedList.length > 0 ? (
          <div className="divide-y divide-slate-200/60 dark:divide-white/[0.05] border-t border-slate-200/60 dark:border-white/[0.05] max-h-[24rem] overflow-y-auto px-2 -mx-2">
            {filteredSavedList.map((note) => (
              <ScratchpadNoteRow
                key={note.id}
                note={note}
                onUpdate={(updated) => upsertScratchpadNote(updated)}
                onTogglePin={(id) => void toggleScratchpadPinned(id)}
                onConvertToTask={(text) => void handleConvertToTask(text)}
                onFlush={(id) => void flushScratchpadNote(id)}
                onDelete={(id) => void deleteScratchpadNote(id)}
              />
            ))}
          </div>
        ) : (
          searchQuery.trim() && (
            <p className="py-3 text-center text-xs text-muted-foreground">
              Không tìm thấy ghi chú khớp &ldquo;{searchQuery.trim()}&rdquo;.
            </p>
          )
        )}
      </CardContent>
    </Card>
  )
}
