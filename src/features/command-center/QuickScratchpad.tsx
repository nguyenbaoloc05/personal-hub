import * as React from 'react'
import { Check, Copy, ExternalLink, FileCode2, Plus, Trash2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import type { ScratchpadNote } from '@/db/types'
import { useData } from '@/store/DataContext'
import { createId } from '@/lib/utils'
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

interface ScratchpadNoteCardProps {
  note: ScratchpadNote
  onUpdate: (note: ScratchpadNote) => void
  onFlush: (id: string) => void
  onDelete: (id: string) => void
}

function ScratchpadNoteCard({ note, onUpdate, onFlush, onDelete }: ScratchpadNoteCardProps) {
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
    <div className="group rounded-lg border border-border bg-background/70 p-2.5 transition-colors focus-within:border-ring/60">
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
        className="w-full resize-none bg-transparent font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
      />

      <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-border/60 pt-1.5">
        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
          {new Date(note.updatedAt).toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>

        <div className="flex items-center gap-1">
          {detectedUrl && (
            <a
              href={detectedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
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
            className="inline-flex h-6 items-center gap-1 rounded px-1.5 font-mono text-[10px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40 cursor-pointer"
            aria-label="Copy ghi chú"
          >
            {copied ? (
              <>
                <Check className="size-3 text-emerald-500" />
                <span className="text-emerald-500">Copied</span>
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
            className="inline-flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-destructive cursor-pointer"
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
  const { upsertScratchpadNote, flushScratchpadNote, deleteScratchpadNote } = useData()

  const [draftId, setDraftId] = React.useState<string>(() => createId())
  const [draftContent, setDraftContent] = React.useState('')
  const [draftCreatedAt, setDraftCreatedAt] = React.useState<number | null>(null)
  const [draftCopied, setDraftCopied] = React.useState(false)
  const [saveState, setSaveState] = React.useState<'idle' | 'saved'>('idle')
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

  const handleDeleteSaved = (id: string) => {
    void deleteScratchpadNote(id)
  }

  const savedList = React.useMemo(
    () =>
      notes
        .filter((n) => n.id !== draftId)
        .sort((a, b) => b.createdAt - a.createdAt),
    [notes, draftId],
  )

  return (
    <Card className="flex flex-col lg:sticky lg:top-6">
      <CardHeader className="pb-3 flex-row items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="size-4 text-muted-foreground shrink-0" />
          <CardTitle className="text-sm truncate">Quick Scratchpad</CardTitle>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono text-[10px] uppercase text-emerald-600 dark:text-emerald-400">
            {saveState === 'saved' ? 'SYNCED' : `${notes.length} NOTES`}
          </span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={handleStartNewNote}
            className="h-6 gap-1 px-2 text-[11px]"
            title="Tạo ô ghi chú mới (Ctrl+Enter)"
          >
            <Plus className="size-3" />
            Mới
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Live Auto-Save Composer */}
        <div className="rounded-lg border border-dashed border-border bg-muted/20 p-2.5 focus-within:border-solid focus-within:border-ring/60 transition-colors">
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
            rows={3}
            placeholder="Dán nhanh link, đoạn code hoặc ghi chú tạm... (tự động đồng bộ Supabase)"
            className="w-full resize-none bg-transparent font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
          />

          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-border/60 pt-1.5">
            <span className="font-mono text-[10px] text-muted-foreground">
              {draftContent.trim() ? 'Đã đồng bộ • Ctrl+Enter thêm thẻ mới' : 'Supabase auto-sync'}
            </span>
            {draftContent.trim() && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleDraftCopy()}
                  className="inline-flex h-6 items-center gap-1 rounded px-1.5 font-mono text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                  aria-label="Copy ghi chú đang nhập"
                >
                  {draftCopied ? (
                    <>
                      <Check className="size-3 text-emerald-500" />
                      <span className="text-emerald-500">Copied</span>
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
                  className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer"
                  aria-label="Xóa ghi chú đang nhập"
                >
                  <Trash2 className="size-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Saved Short Notes List */}
        {savedList.length > 0 && (
          <div className="space-y-2 max-h-[28rem] overflow-y-auto pr-0.5">
            {savedList.map((note) => (
              <ScratchpadNoteCard
                key={note.id}
                note={note}
                onUpdate={(updated) => upsertScratchpadNote(updated)}
                onFlush={(id) => void flushScratchpadNote(id)}
                onDelete={handleDeleteSaved}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
