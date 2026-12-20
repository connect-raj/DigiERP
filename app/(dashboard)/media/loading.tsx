import { MediaGridSkeleton, Skeleton } from '@/components/ui/Skeleton';

export default function Loading() {
  return (
    <div className="flex flex-col gap-5">
      <div className="bg-surface-container-low border-border flex items-center justify-between rounded-xl border p-3">
        <Skeleton className="h-9 w-72" />
      </div>
      <Skeleton className="h-28 w-full rounded-xl" />
      <MediaGridSkeleton count={12} />
    </div>
  );
}
