import { Sparkles } from 'lucide-react';

interface LoadingScreenProps {
  message?: string;
  fullScreen?: boolean;
}

export function LoadingScreen({ message = 'Loading…', fullScreen = true }: LoadingScreenProps) {
  return (
    <div className={`flex flex-col items-center justify-center gap-4 ${fullScreen ? 'fixed inset-0 z-50 bg-background/90 backdrop-blur-sm' : 'py-20'}`}>
      <div className="relative">
        <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#114b3f] to-[#0c372e] flex items-center justify-center shadow-lg">
          <span className="text-[#e0c781] font-serif font-bold text-lg">L</span>
        </div>
        <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-[#e0c781] flex items-center justify-center">
          <Sparkles className="h-2.5 w-2.5 text-[#3a2c08] animate-spin" />
        </span>
      </div>
      <div className="text-center space-y-1">
        <p className="text-sm font-semibold text-foreground">{message}</p>
        <div className="flex items-center gap-1 justify-center">
          {[0, 150, 300].map(delay => (
            <span
              key={delay}
              className="h-1.5 w-1.5 rounded-full bg-primary animate-bounce"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function PageLoader({ message }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-3">
      <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
        <Sparkles className="h-5 w-5 text-primary animate-pulse" />
      </div>
      <p className="text-sm text-muted-foreground">{message ?? 'Loading…'}</p>
    </div>
  );
}

export function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 px-4 py-3 border-b border-border animate-pulse">
      <div className="h-4 w-4 rounded bg-muted" />
      <div className="h-3 bg-muted rounded flex-1 max-w-48" />
      <div className="h-3 bg-muted rounded w-24" />
      <div className="h-5 bg-muted rounded-full w-16" />
      <div className="h-3 bg-muted rounded w-16" />
      <div className="h-3 bg-muted rounded w-20" />
      <div className="h-5 bg-muted rounded w-16" />
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-xl border border-border p-4 space-y-3 animate-pulse">
      <div className="flex items-center gap-2">
        <div className="h-8 w-8 rounded-lg bg-muted" />
        <div className="space-y-1 flex-1">
          <div className="h-3 bg-muted rounded w-3/4" />
          <div className="h-2 bg-muted rounded w-1/2" />
        </div>
      </div>
      <div className="space-y-2">
        <div className="h-2 bg-muted rounded" />
        <div className="h-2 bg-muted rounded w-5/6" />
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="rounded-xl border border-border overflow-hidden">
      <div className="px-4 py-2.5 bg-muted/60 flex gap-6 animate-pulse">
        {[48, 32, 24, 20, 28, 20].map((w, i) => (
          <div key={i} className="h-2 bg-muted rounded" style={{ width: `${w}px` }} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, i) => <SkeletonRow key={i} />)}
    </div>
  );
}
