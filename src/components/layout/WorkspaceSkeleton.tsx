import { Skeleton } from '@/components/ui/skeleton'

export function WorkspaceSkeleton() {
  return (
    <div className="space-y-6" aria-label="Đang tải dữ liệu">
      {/* HUD Skeleton */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-border/70 px-5 py-2.5">
          <Skeleton className="h-3.5 w-36" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-6 w-20" />
          </div>
        </div>
        <div className="grid grid-cols-1 divide-y divide-border/70 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          <div className="p-5 sm:p-6 lg:col-span-4 space-y-3">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-10 w-44" />
            <Skeleton className="h-3.5 w-32" />
          </div>
          <div className="p-5 sm:p-6 lg:col-span-4 space-y-3">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-1.5 w-full" />
            <Skeleton className="h-3 w-24" />
          </div>
          <div className="p-5 sm:p-6 lg:col-span-4 space-y-3">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-3 w-32" />
          </div>
        </div>
      </div>

      {/* Main 2-Column Skeleton */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <div className="rounded-xl border border-border bg-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-7 w-32" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-5 sm:p-6 space-y-3">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-24 w-full" />
          </div>
        </div>

        <div className="lg:col-span-4">
          <div className="rounded-xl border border-border bg-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-6 w-16" />
            </div>
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        </div>
      </div>
    </div>
  )
}

export function AuthSessionSkeleton() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center space-y-2.5">
          <Skeleton className="size-11 rounded-xl" />
          <Skeleton className="h-3 w-44" />
          <Skeleton className="h-7 w-56" />
        </div>
        <div className="rounded-xl border border-border bg-card p-6 space-y-4">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  )
}
