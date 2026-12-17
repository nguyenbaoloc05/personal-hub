import { Keyboard } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface KeyboardShortcutsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const SHORTCUT_GROUPS: Array<{
  title: string
  items: Array<{ keys: string[]; label: string }>
}> = [
  {
    title: 'Điều hướng & Command Palette',
    items: [
      { keys: ['Ctrl', 'K'], label: 'Mở Quick Capture, tìm kiếm toàn cục & chạy lệnh' },
      { keys: ['Alt', 'A'], label: 'Mở / đóng trợ lý Hub AI Agent (Gemini Function Calling)' },
      { keys: ['1', '–', '8'], label: 'Chuyển nhanh 8 tab chính (gồm Lịch & Học chung / Nhóm)' },
      { keys: ['?'], label: 'Mở bảng phím tắt nhanh này' },
    ],
  },
  {
    title: 'Thanh lệnh vạn năng Ctrl+K (kiểu Raycast)',
    items: [
      { keys: ['19h30 mai'], label: 'Tạo sự kiện lịch tự nhiên (vd: Học vi xử lý 19h30 mai báo trước 15p)' },
      { keys: ['pomo 50'], label: 'Bắt đầu ngay phiên Focus Pomodoro tùy biến số phút' },
      { keys: ['> midnight'], label: 'Đổi nhanh 1 trong 6 giao diện Theme tức thì' },
      { keys: ['/go lich'], label: 'Nhảy thẳng tới bất kỳ trang nào hoặc Tổng kết tuần (/go wrapped)' },
      { keys: ['250000 / 4'], label: 'Máy tính nhẩm tức thì — nhấn Enter để copy kết quả' },
      { keys: ['!p1 #doan @mai'], label: 'Ghi nhanh nhiệm vụ kèm ưu tiên, danh mục, deadline' },
      { keys: ['Shift', 'Enter'], label: 'Tạo liên tiếp nhiều task không đóng hộp thoại' },
    ],
  },
  {
    title: 'Pomodoro & Quick Launch Dock',
    items: [
      { keys: ['Alt', '1..9'], label: 'Mở nhanh tối đa 9 liên kết đầu trong Work Zone' },
      { keys: ['Space'], label: 'Chạy / tạm dừng Pomodoro (trong trang Pomodoro / Focus)' },
      { keys: ['F'], label: 'Bật Focus Mode toàn màn hình' },
      { keys: ['Esc'], label: 'Thoát Focus Mode hoặc đóng hộp thoại' },
    ],
  },
]

export function KeyboardShortcutsDialog({ open, onOpenChange }: KeyboardShortcutsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="size-4 text-primary" />
            Phím tắt &amp; Cú pháp nhanh
          </DialogTitle>
          <DialogDescription>
            Thao tác không cần rời tay khỏi bàn phím trên Engineer Command Center.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {group.title}
              </div>
              <div className="divide-y divide-border/60 rounded-lg border border-border/80 bg-muted/20">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <span className="text-foreground/90">{item.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) =>
                        k === '–' ? (
                          <span key={idx} className="text-muted-foreground">
                            –
                          </span>
                        ) : (
                          <kbd
                            key={idx}
                            className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground shadow-2xs"
                          >
                            {k}
                          </kbd>
                        ),
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
