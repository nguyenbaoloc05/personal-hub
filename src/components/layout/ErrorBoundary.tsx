import * as React from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ErrorBoundaryState {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Đã xảy ra lỗi hiển thị không mong muốn.',
    }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[PersonalHub ErrorBoundary]', error, info.componentStack)
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-6 text-foreground">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-center shadow-xl space-y-4">
          <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-destructive/12 text-destructive">
            <AlertTriangle className="size-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-heading text-lg font-semibold">Đã gặp sự cố hiển thị</h1>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Dữ liệu của bạn trên Supabase vẫn an toàn. Hãy tải lại trang để tiếp tục làm việc.
            </p>
          </div>
          {this.state.message && (
            <pre className="max-h-24 overflow-auto rounded-lg border border-border bg-muted/40 p-2.5 text-left font-mono text-[11px] text-muted-foreground">
              {this.state.message}
            </pre>
          )}
          <Button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full gap-2"
          >
            <RefreshCw className="size-4" />
            Tải lại ứng dụng
          </Button>
        </div>
      </div>
    )
  }
}
