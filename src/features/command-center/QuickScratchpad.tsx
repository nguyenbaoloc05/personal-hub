import * as React from 'react'
import { Check, Copy, ExternalLink, FileCode2, Plus, Trash2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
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

interface ScratchpadNoteRowProps {
  note: ScratchpadNote
  onUpdate: (note: ScratchpadNote) => void
  onFlush: (id: string) => void
  onDelete: (id: string) => void
}

function ScratchpadNoteRow({ note, onUpdate, onFlush, onDelete }: ScratchpadNoteRowProps) {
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
    <div className="group py-3 transition-colors first:pt-2 last:pb-0">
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
        className="w-full resize-none bg-transparent font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground/70 focus:outline-none"
      />

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] text-muted-foreground/75 tabular-nums">
          {new Date(note.updatedAt).toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>

        <div className="flex items-center gap-1 opacity-80 transition-opacity group-hover:opacity-100">
          {detectedUrl && (
            <a
              href={detectedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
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
            className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 font-mono text-[10px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40 cursor-pointer"
            aria-label="Copy ghi chú"
          >
            {copied ? (
              <>
                <Check className="size-3 text-primary" />
                <span className="text-primary">Copied</span>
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
            className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-destructive cursor-pointer"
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

  const savedList = React.useMemo(
    () =>
      notes
        .filter((n) => n.id !== draftId)
        .sort((a, b) => b.createdAt - a.createdAt),
    [notes, draftId],
  )

  return (
    <Card className="flex flex-col lg:sticky lg:top-20">
      <CardHeader className="pb-3 flex-row items-center justify-between gap-2 space-y-0">
        <div className="flex items-center gap-2 min-w-0">
          <FileCode2 className="size-4 text-muted-foreground shrink-0" />
          <CardTitle className="truncate">Quick Scratchpad</CardTitle>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-[10px] uppercase text-primary tabular-nums">
            {saveState === 'saved' ? 'Synced' : `${notes.length}`}
          </span>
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

      <CardContent className="space-y-3">
        {/* Clean Surface Composer — zero nested heavy box */}
        <div className="rounded-lg bg-muted/40 p-3 focus-within:ring-2 focus-within:ring-ring/35 transition-shadow">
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
            placeholder="Dán nhanh link, đoạn code hoặc ghi chú tạm..."
            className="w-full resize-none bg-transparent font-mono text-xs leading-relaxed text-foreground placeholder:text-muted-foreground/75 focus:outline-none"
          />

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
            <span className="font-mono text-[10px] text-muted-foreground/80">
              {draftContent.trim() ? 'Tự lưu • Ctrl+Enter tạo mới' : 'Tự lưu lên Supabase'}
            </span>
            {draftContent.trim() && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleDraftCopy()}
                  className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 font-mono text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                  aria-label="Copy ghi chú đang nhập"
                >
                  {draftCopied ? (
                    <>
                      <Check className="size-3 text-primary" />
                      <span className="text-primary">Copied</span>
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
                  className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer"
                  aria-label="Xóa ghi chú đang nhập"
                >
                  <Trash2 className="size-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Hairline-divided Saved Notes */}
        {savedList.length > 0 ? (
          <div className="divide-y divide-border/60 max-h-[26rem] overflow-y-auto pr-1">
            {savedList.map((note) => (
              <ScratchpadNoteRow
                key={note.id}
                note={note}
                onUpdate={(updated) => upsertScratchpadNote(updated)}
                onFlush={(id) => void flushScratchpadNote(id)}
                onDelete={(id) => void deleteScratchpadNote(id)}
              />
            ))}
          </div>
        ) : (
          !draftContent.trim() && (
            <EmptyState
              compact
              icon={FileCode2}
              title="Chưa có ghi chú tạm"
              description="Gõ hoặc dán link/code vào ô phía trên để tự lưu ngay."
            />
          )
        )}
      </CardContent>
    </Card>
  )
}
