import * as React from 'react'
import { FolderKanban, Radio } from 'lucide-react'
import { StudyRoomPanel } from './StudyRoomPanel'
import { TeamSpacePanel } from './TeamSpacePanel'
import { cn } from '@/lib/utils'

export function CollabView() {
  const [subTab, setSubTab] = React.useState<'room' | 'team'>('room')

  return (
    <div className="space-y-5" data-testid="collab-view">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-semibold tracking-tight sm:text-2xl">
            Học chung &amp; Đồ án nhóm
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Cộng tác thời gian thực qua Supabase Realtime — giữ tập trung sâu và đồng bộ tiến độ tức thì.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Chế độ cộng tác"
          className="inline-flex self-start sm:self-auto rounded-xl border border-border bg-muted/50 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'room'}
            data-testid="collab-tab-room"
            onClick={() => setSubTab('room')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
              subTab === 'room'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Radio className="size-3.5 text-primary" />
            Phòng học chung
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'team'}
            data-testid="collab-tab-team"
            onClick={() => setSubTab('team')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
              subTab === 'team'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <FolderKanban className="size-3.5 text-[var(--accent-secondary)]" />
            Đồ án nhóm
          </button>
        </div>
      </div>

      {subTab === 'room' ? <StudyRoomPanel /> : <TeamSpacePanel />}
    </div>
  )
}
