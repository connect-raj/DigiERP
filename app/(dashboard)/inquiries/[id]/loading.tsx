import { DetailPageSkeleton } from '@/components/ui/Skeleton';

export default function Loading() {
  return <DetailPageSkeleton kpiCount={0} cards={2} showTable={false} />;
}
